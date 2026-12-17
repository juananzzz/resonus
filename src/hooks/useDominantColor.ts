/**
 * Extracts a background color from the cover art (dominant color) and
 * normalizes it to a pleasant tone: saturation is clamped (to avoid neon) and
 * lightness is clamped to a narrow band, so that text and controls are always
 * legible regardless of the cover art. This is what Spotify/Apple Music do with
 * the cover color.
 *
 * Which band depends on the appearance: medium-dark under the dark theme, pale
 * under the light one. The tint has to be a shade of the page it sits on — a
 * dark tinted bar in the middle of a white app is not a tint, it is a hole —
 * and keeping it on the right side of the line is also what lets every screen
 * using it go on writing over it in the ordinary text colour.
 */
import { useEffect, useState } from 'react';

import { CACHED_COVER, COVER } from '@/api/data';
import { cacheWrite } from '@/lib/boundedCache';
import { BACKGROUND_TINTS, colors as theme, useThemeMode, type ThemeMode } from '@/theme';

function hexToRgb(hex: string): [number, number, number] | null {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) return null;
  const n = parseInt(m[1], 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function rgbToHsl(r: number, g: number, b: number): [number, number, number] {
  r /= 255;
  g /= 255;
  b /= 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  const d = max - min;
  let h = 0;
  let s = 0;
  if (d !== 0) {
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    if (max === r) h = (g - b) / d + (g < b ? 6 : 0);
    else if (max === g) h = (b - r) / d + 2;
    else h = (r - g) / d + 4;
    h /= 6;
  }
  return [h, s, l];
}

function hslToHex(h: number, s: number, l: number): string {
  let r: number;
  let g: number;
  let b: number;
  if (s === 0) {
    r = g = b = l;
  } else {
    const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
    const p = 2 * l - q;
    const hue = (t: number) => {
      if (t < 0) t += 1;
      if (t > 1) t -= 1;
      if (t < 1 / 6) return p + (q - p) * 6 * t;
      if (t < 1 / 2) return q;
      if (t < 2 / 3) return p + (q - p) * (2 / 3 - t) * 6;
      return p;
    };
    r = hue(h + 1 / 3);
    g = hue(h);
    b = hue(h - 1 / 3);
  }
  const to = (x: number) =>
    Math.round(x * 255)
      .toString(16)
      .padStart(2, '0');
  return `#${to(r)}${to(g)}${to(b)}`;
}

/**
 * The same hue at another lightness, saturation capped: a cover's colour made
 * into a fill or an ink that reads against the page (the player's controls).
 */
export function toneOf(hex: string, lightness: number, maxSaturation: number): string {
  const rgb = hexToRgb(hex);
  if (!rgb) return hex;
  const [h, s] = rgbToHsl(rgb[0], rgb[1], rgb[2]);
  return hslToHex(h, Math.min(s, maxSaturation), lightness);
}

/** Saturation of a hex color in HSL, or -1 if it cannot be read. */
function saturationOf(hex: string): number {
  const rgb = hexToRgb(hex);
  if (!rgb) return -1;
  return rgbToHsl(rgb[0], rgb[1], rgb[2])[1];
}

/**
 * Picks the accent from the four colors iOS returns.
 *
 * They come labeled by role, not by vibrancy: `background` is the dominant
 * area of the cover and `primary`, `secondary` and `detail` are the foreground
 * ones in order of how much of the cover they take. The dominant area is the
 * one that reads as "the color of this cover", so it wins whenever it carries
 * any color at all; the covers it fails on are the ones whose dominant area is
 * a white border or a black void, and there the foreground colors are all
 * there is. Among those, order beats saturation unless the gap is wide: a
 * small vivid detail should not push aside the color the cover is made of.
 */
function pickIosColor(
  background: string | undefined,
  primary: string | undefined,
  secondary: string | undefined,
  detail: string | undefined,
): string | undefined {
  const NEUTRAL = 0.15;
  const CLEARLY_MORE = 1.5;

  if (background && saturationOf(background) >= NEUTRAL) return background;

  let best: string | undefined;
  let bestSat = 0;
  for (const hex of [primary, secondary, detail]) {
    if (!hex) continue;
    const s = saturationOf(hex);
    if (s < NEUTRAL) continue;
    if (!best || s >= bestSat * CLEARLY_MORE) {
      best = hex;
      bestSat = s;
    }
  }

  return best || background;
}

/**
 * Clamps saturation and lightness into the readable band for the appearance.
 *
 * The light band is narrower and sits high (0.88–0.94): a pale wash keeps the
 * hue of the cover while leaving black text on it at well over the contrast the
 * dark band gives white text. Saturation is allowed a little further up there
 * because at that lightness a clamp of 0.55 comes out as grey.
 */
/** A colour already read off a cover, brought into another appearance's band:
 *  the same hue, the lightness and saturation the other theme uses. */
export function tintForMode(hex: string, mode: ThemeMode, vivid = false): string {
  return normalize(hex, mode, vivid);
}

function normalize(hex: string, mode: ThemeMode, vivid: boolean): string {
  const rgb = hexToRgb(hex);
  if (!rgb) return hex;
  const [h, s, l] = rgbToHsl(rgb[0], rgb[1], rgb[2]);
  if (mode === 'light') {
    return vivid
      ? hslToHex(h, Math.min(s, 0.8), Math.min(Math.max(l, 0.82), 0.9))
      : hslToHex(h, Math.min(s, 0.7), Math.min(Math.max(l, 0.88), 0.94));
  }
  return vivid
    ? hslToHex(h, Math.min(s, 0.7), Math.min(Math.max(l, 0.28), 0.4))
    : hslToHex(h, Math.min(s, 0.55), Math.min(Math.max(l, 0.2), 0.32));
}

/**
 * Size asked for when the image is only going to be reduced to one colour.
 *
 * `getColors` downloads on its own — it doesn't share expo-image's cache — so
 * asking for the same 500 or 600 px the screen is already showing meant
 * fetching every cover twice at full size. A small copy quantizes to the same
 * colour for a fraction of the bytes.
 *
 * It's also one single size across the app: the player and the mini player had
 * to agree on one already, or the same song came out two different colours on
 * two screens. Now everything reads the same pixels.
 */
const PALETTE_SIZE = COVER.thumb;

/** The same cover, small, when it's a server cover URL — Subsonic asks for
 *  `size`, Jellyfin for `fillWidth`/`fillHeight`. Anything else (local files,
 *  radio art) is left exactly as it is. */
function paletteUri(uri: string): string {
  return uri.replace(/([?&](?:size|fillWidth|fillHeight)=)\d+/g, `$1${PALETTE_SIZE}`);
}

/**
 * The same colour, worked out once and awaited: the palette, the platform's
 * own picker and the band, outside React, for callers the hook cannot reach -
 * the widget's handover runs from the player's store, not from a component,
 * and the radio art reads colours on its way to drawing a file.
 * The plain tint is what comes back when there is no cover to read or it
 * cannot be read, which is also what the hook falls back to.
 */
export async function dominantColorOf(
  uri: string | undefined,
  mode: ThemeMode,
  vivid = false,
): Promise<string> {
  return (await coverColorOf(uri, mode, vivid)) ?? theme.surfaceHighlight;
}

/**
 * `dominantColorOf`, but null when the cover could not be read: the download
 * failed, or (Android) the palette did and every swatch came back as the
 * fallback, which the library would otherwise cache for the session.
 */
export async function coverColorOf(
  uri: string | undefined,
  mode: ThemeMode,
  vivid = false,
): Promise<string | null> {
  // A cover marked as cache-only (offline, see `CACHED_COVER`) is not a URL
  // and is not ours to fetch: `getColors` downloads on its own, so it would
  // be exactly the request offline mode is there to avoid. The tint stays the
  // plain one, which is what a cover nobody can see should look like.
  if (!uri || uri.startsWith(CACHED_COVER)) return null;
  const src = paletteUri(uri);
  // Keyed by the small URL: two screens showing the same cover at different
  // sizes now share one cached palette. `quality` is read on iOS only, where
  // it decides how much of the image is looked at before averaging, and the
  // URL above already brought the cover down to `PALETTE_SIZE`, so there is
  // nothing to save by looking at less than all of it.
  try {
    const { getColors, cache } = await import('react-native-image-colors');
    const fallback = theme.surfaceHighlight;
    const res = await getColors(src, { fallback, cache: true, key: src, quality: 'high' });
    if (!res) return null;
    const swatches = Object.entries(res).filter(
      ([k]) => k !== 'platform' && k !== 'quality' && k !== 'average',
    );
    if (swatches.length > 0 && swatches.every(([, v]) => v === fallback)) {
      cache.removeItem(src);
      return null;
    }
    let c: string = theme.surfaceHighlight;
    if (res.platform === 'android') {
      // A swatch the palette did not find comes back as the fallback: a black
      // and white photo has no vibrant one, and taking it painted it grey.
      const found = [res.vibrant, res.darkVibrant, res.muted, res.dominant, res.average];
      c = found.find((x) => x && x !== fallback) || c;
    } else if (res.platform === 'ios') {
      c = pickIosColor(res.background, res.primary, res.secondary, res.detail) || c;
    } else if (res.platform === 'web') {
      c = res.vibrant || res.darkVibrant || res.dominant || c;
    }
    return normalize(c, mode, vivid);
  } catch {
    return null;
  }
}

/** Every plain tint `dominantColorOf` can answer with when a cover could not
 *  be read, in any appearance, background tint and band. */
const PLAIN_TINTS = new Set(
  Object.values(BACKGROUND_TINTS).flatMap(({ dark, light }) =>
    [dark.surfaceHighlight, light.surfaceHighlight].flatMap((c) => [
      c.toLowerCase(),
      ...(['dark', 'light'] as const).flatMap((m) => [
        normalize(c, m, true).toLowerCase(),
        normalize(c, m, false).toLowerCase(),
      ]),
    ]),
  ),
);

/** Whether a colour is the plain tint rather than one read off a cover. */
export function isPlainTint(c: string): boolean {
  return PLAIN_TINTS.has(c.toLowerCase());
}

/**
 * Colours already worked out, by palette URL, appearance and band. Filled as
 * covers are read, so a screen opened again draws its tint on the first frame
 * instead of starting from the plain one and jumping (which `getColors`'s own
 * cache cannot prevent: it answers asynchronously even when it has the answer).
 *
 * The key multiplies with every cover seen, so the map is bounded: past
 * `RESOLVED_CAP` the entry that came first leaves, and a colour that left is
 * worked out again from the palette the image loader already keeps.
 */
const resolved = new Map<string, string>();
/** Addresses × appearance × band; the same ceiling the cover memo holds to. */
const RESOLVED_CAP = 4096;

function resolvedKey(src: string, mode: ThemeMode, vivid: boolean): string {
  return `${mode}|${vivid ? 'v' : 'c'}|${src}`;
}

/**
 * The cover's colour, and whether it is known yet. `known` is false only
 * while a cover nobody has read before is being read: a screen can keep its
 * tint out of sight until then and fade it in, rather than paint the plain
 * one first and jump.
 *
 * `vivid` is a brighter, more saturated band for a header that fades into the
 * page, where the colour is behind the title rather than under body text.
 */
export function useCoverTint(uri?: string, vivid = false): { color: string; known: boolean } {
  // Switching appearance re-runs the whole thing: the palette `getColors`
  // returns is cached, so this is a second pass through `normalize` and not a
  // second download.
  const mode = useThemeMode();
  // A cover marked as cache-only (offline, see `CACHED_COVER`) is not a URL
  // and is not ours to fetch: `getColors` downloads on its own, so it would
  // be exactly the request offline mode is there to avoid. The tint stays the
  // plain one, which is what a cover nobody can see should look like.
  const readable = !!uri && !uri.startsWith(CACHED_COVER);
  const src = readable ? paletteUri(uri) : undefined;
  const key = src ? resolvedKey(src, mode, vivid) : undefined;
  const [read, setRead] = useState<{ key: string; color: string } | undefined>(undefined);

  useEffect(() => {
    if (!src || !key || resolved.has(key)) return;
    let active = true;
    // One reader for every caller: `dominantColorOf` does the palette work
    // (and answers with the plain tint when there is no cover to read), and
    // the result lands in the cache this hook is drawn from.
    coverColorOf(src, mode, vivid).then((read) => {
      const c = read ?? theme.surfaceHighlight;
      // A cover that could not be read is not remembered: the next screen
      // that shows it asks again.
      if (read) cacheWrite(resolved, key, c, RESOLVED_CAP);
      if (active) setRead({ key, color: c });
    });
    return () => {
      active = false;
    };
  }, [src, key, mode, vivid]);

  if (!key) return { color: theme.surfaceHighlight, known: true };
  const color = resolved.get(key) ?? (read?.key === key ? read.color : undefined);
  return color ? { color, known: true } : { color: theme.surfaceHighlight, known: false };
}

/**
 * The cover's colour (see `useCoverTint`). While a new cover is being read the
 * last colour stays, so the player moving on to the next song eases from one
 * tint to the other instead of passing through the plain one.
 */
export function useDominantColor(uri?: string, vivid = false): string {
  const { color, known } = useCoverTint(uri, vivid);
  const [last, setLast] = useState(color);
  if (known && color !== last) setLast(color);
  return known ? color : last;
}

/** Relative luminance of a `#rrggbb` colour, 0..1; anything else reads as 0. */
function lum(hex: string | undefined): number {
  const m = /^#?([0-9a-f]{6})/i.exec(hex ?? '');
  if (!m) return 0;
  const n = parseInt(m[1], 16);
  const ch = (v: number) => {
    const x = v / 255;
    return x <= 0.03928 ? x / 12.92 : Math.pow((x + 0.055) / 1.055, 2.4);
  };
  return 0.2126 * ch((n >> 16) & 255) + 0.7152 * ch((n >> 8) & 255) + 0.0722 * ch(n & 255);
}

/** The lightest and the darkest of a cover's average and most common colour. */
export interface CoverBrightness {
  lightest: number;
  darkest: number;
}

const brightness = new Map<string, CoverBrightness>();

/**
 * How light a cover is, 0..1, for whatever is drawn over a blurred copy of it:
 * its average colour and its most common one, the lighter and the darker of
 * the two. Light text over it minds the lightest (a mostly white cover with a
 * dark figure in the middle still counts as light), dark text the darkest.
 * Null until read, and for a cover that cannot be read. Same small copy and
 * same cached palette as the tint, so it costs no second download.
 */
export function useCoverBrightness(uri?: string): CoverBrightness | null {
  const readable = !!uri && !uri.startsWith(CACHED_COVER);
  const src = readable ? paletteUri(uri) : undefined;
  const [read, setRead] = useState<{ src: string; v: CoverBrightness } | undefined>(undefined);
  useEffect(() => {
    if (!src || brightness.has(src)) return;
    let active = true;
    (async () => {
      try {
        const { getColors } = await import('react-native-image-colors');
        // The tint's own fallback, not one of its own: the two share one cached
        // palette, and the tint tells a swatch the palette did not find by it.
        const fallback = theme.surfaceHighlight;
        const res = await getColors(src, { fallback, cache: true, key: src, quality: 'high' });
        let found: (string | undefined)[] = [];
        if (res.platform === 'android') found = [res.average, res.dominant];
        else if (res.platform === 'ios') found = [res.background];
        else if (res.platform === 'web') found = [res.dominant];
        const lums = found.filter((x): x is string => !!x && x !== fallback).map(lum);
        if (lums.length === 0) return;
        const v = { lightest: Math.max(...lums), darkest: Math.min(...lums) };
        brightness.set(src, v);
        if (active) setRead({ src, v });
      } catch {
        // Unreadable: the plain wash, as before.
      }
    })();
    return () => {
      active = false;
    };
  }, [src]);
  if (!src) return null;
  return read?.src === src ? read.v : brightness.get(src) ?? null;
}

/** Brightest a blurred cover may show through its wash under the dark
 *  appearance (relative luminance): white text keeps about 7:1 on it. */
const DARK_WASH_CEILING = 0.1;
/** Darkest it may show under the light appearance, as a gamma-encoded channel
 *  (0.82 is about #d1d1d1): the grey secondary text still reads. */
const LIGHT_WASH_FLOOR = 0.82;
/** How far a patch of the blurred cover strays from the palette's reading. */
const LOCAL_SPREAD = 2;

/**
 * The wash over a blurred cover (album pages, the player, the lyrics), there
 * so the page's text keeps its contrast. A fixed one was not enough at the
 * ends: under the dark appearance a nearly white cover left light text on mid
 * grey, and under the light one a nearly black cover left grey text on grey.
 * The further the cover is from the page's own side, the stronger the wash;
 * covers already near it keep `colors.coverWash`, which is also the answer
 * until the cover has been read.
 */
export function useCoverWash(uri?: string): string {
  const b = useCoverBrightness(uri);
  const mode = useThemeMode();
  if (!b) return theme.coverWash;
  // The palette reads the whole cover, but blurred over a screen its light and
  // dark parts spread out unevenly: a white cover with a dark pattern measured
  // a third of the brightness its white corners showed through the wash. So
  // the brightest patch is taken as twice the reading, the darkest as half.
  const lightest = Math.min(1, b.lightest * LOCAL_SPREAD);
  const darkest = b.darkest / LOCAL_SPREAD;
  if (mode === 'dark') {
    // Washed black by `a`, a luminance drops roughly by (1 - a)^2.2.
    if (lightest <= 0) return theme.coverWash;
    const a = Math.min(0.8, Math.max(0.42, 1 - Math.pow(DARK_WASH_CEILING / lightest, 1 / 2.2)));
    return `rgba(0,0,0,${a.toFixed(2)})`;
  }
  // Washed white by `a`, a channel v (gamma encoded) becomes v + (1 - v) a.
  const v = Math.pow(darkest, 1 / 2.2);
  const a = v >= LIGHT_WASH_FLOOR ? 0.5 : Math.min(0.85, Math.max(0.5, (LIGHT_WASH_FLOOR - v) / (1 - v)));
  return `rgba(255,255,255,${a.toFixed(2)})`;
}
