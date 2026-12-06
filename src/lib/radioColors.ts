/** Colours for the radio cards, worked out from each radio's own. */

/**
 * The colours of the aurora behind a radio card, all turned out of the
 * radio's own: one warmer and brighter, one cooler, one deep for the
 * shadows, and a light one for the glow. Saturation is pushed up to a floor,
 * so a greyish radio colour still gives a background with some life in it.
 */
export function auroraTones(hex: string): { warm: string; cool: string; deep: string; glow: string } {
  const [h, s] = toHsl(hex);
  const at = (dh: number, sat: number, l: number) => hslToHex((h + dh + 360) % 360, Math.max(sat, s), l);
  return { warm: at(35, 80, 52), cool: at(-60, 65, 40), deep: at(-25, 55, 13), glow: at(20, 90, 68) };
}

/** `#rrggbb` as hue (0..360), saturation and lightness (0..100). */
export function toHsl(hex: string): [number, number, number] {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex);
  const n = m ? parseInt(m[1], 16) : 0x444444;
  const r = ((n >> 16) & 255) / 255;
  const g = ((n >> 8) & 255) / 255;
  const b = (n & 255) / 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  if (max === min) return [0, 0, l * 100];
  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  const h = max === r ? (g - b) / d + (g < b ? 6 : 0) : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [h * 60, s * 100, l * 100];
}

/** Hue (0..360), saturation and lightness (0..100) as `#rrggbb`. */
export function hslToHex(h: number, s: number, l: number): string {
  const sat = s / 100;
  const lig = l / 100;
  const k = (n: number) => (n + h / 30) % 12;
  const a = sat * Math.min(lig, 1 - lig);
  const f = (n: number) => lig - a * Math.max(-1, Math.min(k(n) - 3, 9 - k(n), 1));
  const hex = (v: number) => Math.round(v * 255).toString(16).padStart(2, '0');
  return `#${hex(f(0))}${hex(f(8))}${hex(f(4))}`;
}

/**
 * The colour a radio's screen goes on in under its header: the aurora's
 * cool tone rather than the radio's own, so the header fades from two
 * colours into one of them instead of into a third that muddies them.
 */
export function radioPageColor(hex: string): string {
  return auroraTones(hex).cool;
}
