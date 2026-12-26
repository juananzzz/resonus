/**
 * The size at which a name fits one line of a poster, worked out from its
 * letters. The poster is captured off screen, so it cannot wait for a layout
 * pass to shrink it. A rough width is enough: what still overflows is cut with
 * an ellipsis. Pure, so it can be tested.
 */

/** Width of a letter in the poster's bold, as a share of the font size. */
function letter(c: string): number {
  if (/[iljtf.,:;'’!|()\s]/.test(c)) return 0.34;
  if (/[mwMW@%]/.test(c)) return 0.92;
  if (/[A-Z0-9&]/.test(c)) return 0.68;
  // Chinese, Japanese and Korean fill the square.
  if (/[\u1100-\u11ff\u2e80-\u9fff\uac00-\ud7af\uf900-\ufaff\uff00-\uffef]/.test(c)) return 1;
  return 0.6;
}

/** `spacing` as a share of the size too, usually negative. */
export function fitSize(text: string, size: number, width: number, spacing = 0, min = 0.4): number {
  const ems = [...text].reduce((sum, c) => sum + letter(c) + spacing, 0);
  if (ems <= 0) return size;
  return Math.max(size * min, Math.min(size, width / ems));
}

/** A name in two lines, broken where they come out most alike, if it has a space. */
export function twoLines(text: string): string[] {
  const words = text.trim().split(/\s+/);
  if (words.length < 2) return [text];
  let best = [text];
  let longest = Infinity;
  for (let i = 1; i < words.length; i++) {
    const pair = [words.slice(0, i).join(' '), words.slice(i).join(' ')];
    const n = Math.max(pair[0].length, pair[1].length);
    if (n < longest) {
      longest = n;
      best = pair;
    }
  }
  return best;
}

/**
 * A slant and a stretch as a turn, a scale and another turn. Android leaves
 * `skewX` out of a view's transform, but two views, one inside the other, can
 * hold these three. Angles in radians.
 */
export function slantParts(
  degrees: number,
  tall: number,
): { outer: number; scaleX: number; scaleY: number; inner: number } {
  // [[1, b], [0, d]] = R(outer) · diag(scaleX, scaleY) · R(inner)
  const b = Math.tan((degrees * Math.PI) / 180) * tall;
  const d = tall;
  const e = (1 + d) / 2;
  const f = (1 - d) / 2;
  const g = b / 2;
  const h = -b / 2;
  const q = Math.hypot(e, h);
  const r = Math.hypot(f, g);
  const a1 = Math.atan2(g, f);
  const a2 = Math.atan2(h, e);
  return { outer: (a2 + a1) / 2, scaleX: q + r, scaleY: q - r, inner: (a2 - a1) / 2 };
}
