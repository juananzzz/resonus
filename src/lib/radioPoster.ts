/** What a radio's poster is made of: its two inks, and how its name is set. */

import { art } from './artPalette';

export interface PosterInks {
  /** The colour it is printed on, which the photo takes too. */
  paper: string;
  /** The name's. */
  ink: string;
}

/** The order is what gives each radio its colour: change a colour, not its
 *  place, or everybody's radios swap. */
export const POSTER_INKS: readonly PosterInks[] = [
  { paper: art.brick, ink: art.cream },
  { paper: art.rose, ink: art.bark },
  { paper: art.mustard, ink: art.navy },
  { paper: art.mint, ink: art.ink },
  { paper: art.blue, ink: art.cream },
  { paper: art.tangerine, ink: art.bark },
  { paper: art.lilac, ink: art.navy },
  { paper: art.sage, ink: art.ink },
  { paper: art.sand, ink: art.brick },
  { paper: art.sky, ink: art.navy },
];

function hash(key: string): number {
  let h = 0;
  for (let i = 0; i < key.length; i++) h = (h * 31 + key.charCodeAt(i)) | 0;
  return Math.abs(h);
}

/**
 * The inks of the radio `id`: always its own, unless a radio before it on the
 * shelf already has them, and then the next free ones. `shelf` is the ids in
 * the order they are shown.
 */
export function posterInks(id: string, shelf: readonly string[] = []): PosterInks {
  const n = POSTER_INKS.length;
  const taken = new Set<number>();
  // Not on the shelf (opened from a link): its own, whatever the others wear.
  for (const other of shelf.includes(id) ? shelf : []) {
    if (taken.size === n) taken.clear();
    let i = hash(other) % n;
    while (taken.has(i)) i = (i + 1) % n;
    if (other === id) return POSTER_INKS[i];
    taken.add(i);
  }
  return POSTER_INKS[hash(id) % n];
}

/** Width of a capital in the heaviest weight, in ems, rounded up. */
function charWidth(c: string): number {
  if (/[\u1100-\u11ff\u2e80-\u9fff\uac00-\ud7af\uf900-\ufaff\uff00-\uffef]/.test(c)) return 1.05;
  if (/[MWШЩЖЮ@%]/.test(c)) return 0.92;
  if (/[IÍÌÎÏ1.,:;'’!|/()-]/.test(c)) return 0.42;
  if (c === ' ') return 0.25;
  return 0.69;
}

const TRACKING = 0.04;

function lineWidth(text: string): number {
  let w = 0;
  for (const c of text) w += charWidth(c) - TRACKING;
  return w;
}

/** Every way to put `words` on `lines` lines, the narrowest one. */
function breakInto(words: string[], lines: number): string[] | null {
  if (words.length < lines) return null;
  const join = (ws: string[]) => ws.join(' ').replace(/- /g, '-');
  if (lines === 1) return [join(words)];
  let best: string[] | null = null;
  let bestWidth = Infinity;
  for (let i = 1; i <= words.length - lines + 1; i++) {
    const rest = breakInto(words.slice(i), lines - 1);
    if (!rest) continue;
    const all = [join(words.slice(0, i)), ...rest];
    const width = Math.max(...all.map(lineWidth));
    if (width < bestWidth) {
      best = all;
      bestWidth = width;
    }
  }
  return best;
}

/** From one line to the next, in ems. */
export const POSTER_LEADING = 0.88;

/**
 * The name in capitals, broken into the lines that let it be printed largest
 * in a box of `width` by `height`. Never below a tenth of the width, where it
 * stops being a poster: a longer name than that gets cut by the caller.
 */
export function posterName(
  name: string,
  width: number,
  height: number,
): { lines: string[]; size: number } {
  const words = name
    .trim()
    .toUpperCase()
    .replace(/(\p{L})-(?=[\p{L}\d])/gu, '$1- ')
    .split(/\s+/)
    .slice(0, 12);
  let out = { lines: [words.join(' ')], size: 0 };
  for (let n = 1; n <= 4; n++) {
    const lines = breakInto(words, n);
    if (!lines) break;
    const wide = Math.max(...lines.map(lineWidth), 0.1);
    const size = Math.min(width / wide, height / (n * POSTER_LEADING), width * 0.32);
    if (size > out.size) out = { lines, size };
  }
  return { lines: out.lines, size: Math.floor(Math.max(out.size, width * 0.1)) };
}
