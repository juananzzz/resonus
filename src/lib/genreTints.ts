/** Stable hue derived from the genre name. */
function genreHue(name: string): number {
  let h = 0;
  for (let i = 0; i < name.length; i++) h = name.charCodeAt(i) + ((h << 5) - h);
  return Math.abs(h) % 360;
}

/**
 * How bright a card is, and how bright the writing on it is, as sRGB relative
 * luminance rather than as a lightness. The saturation is the accent's own.
 *
 * Both numbers are read against `#1DB954`, which measures 0.356 at 73%: a card
 * is a shade under the app's green and just as saturated, so a grid of them
 * carries the weight everything else on the page does. Pale is what they were
 * first, and pale was the one thing in the app that looked borrowed.
 *
 * They also fix the contrast of the writing, at (0.30 + 0.05) / (0.02 + 0.05),
 * for every hue at once.
 */
const CARD_LUMA = 0.3;
const INK_LUMA = 0.02;
const SATURATION = 0.72;

function hslLuminance(h: number, s: number, l: number): number {
  const c = (1 - Math.abs(2 * l - 1)) * s;
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
  const m = l - c / 2;
  const [r, g, b] = (
    h < 60
      ? [c, x, 0]
      : h < 120
        ? [x, c, 0]
        : h < 180
          ? [0, c, x]
          : h < 240
            ? [0, x, c]
            : h < 300
              ? [x, 0, c]
              : [c, 0, x]
  ).map((v) => {
    const u = v + m;
    return u <= 0.03928 ? u / 12.92 : ((u + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/**
 * The lightness that puts a hue at `target` brightness.
 *
 * One lightness for every hue is not one brightness: yellow at 60% is three
 * times as bright as blue at the same 60%, and a grid built that way reads as a
 * random handful of colours rather than as a palette. Solved rather than
 * tabulated, and remembered per hue, so the saturation and the two targets
 * above stay the only numbers anybody has to touch.
 */
const solved = new Map<string, number>();
function lightnessFor(hue: number, target: number): number {
  const key = `${hue}:${target}`;
  const seen = solved.get(key);
  if (seen !== undefined) return seen;
  let lo = 0;
  let hi = 1;
  for (let i = 0; i < 20; i++) {
    const mid = (lo + hi) / 2;
    if (hslLuminance(hue, SATURATION, mid) < target) lo = mid;
    else hi = mid;
  }
  const l = Math.round((lo + hi) * 5000) / 100;
  solved.set(key, l);
  return l;
}

export function genreColors(name: string): { card: string; ink: string } {
  const hue = genreHue(name);
  const s = SATURATION * 100;
  return {
    card: `hsl(${hue}, ${s}%, ${lightnessFor(hue, CARD_LUMA)}%)`,
    ink: `hsl(${hue}, ${s}%, ${lightnessFor(hue, INK_LUMA)}%)`,
  };
}
