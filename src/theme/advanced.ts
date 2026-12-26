/**
 * The fine print of a theme: the `advanced` block of its file. Only whoever
 * writes the file ever meets it; the app has no setting for any of this.
 * Plain data, like the rest (`theme/custom`): only what is set is kept, and
 * docs/THEMES.md says what each thing does.
 */

/** The steps of the type scale, by what they are for. */
export const TEXT_ROLES = ['tiny', 'small', 'normal', 'heading', 'title', 'huge'] as const;
export type TextRole = (typeof TEXT_ROLES)[number];
/** What each step measures in the app without a theme. */
export const ROLE_SIZES: Record<TextRole, number> = { tiny: 12, small: 14, normal: 16, heading: 20, title: 24, huge: 32 };

export const PART_NAMES = ['card', 'box', 'chip', 'button', 'sheet', 'row', 'cover', 'nav', 'mini', 'play'] as const;
export type PartName = (typeof PART_NAMES)[number];

export const CONTROLS = ['shuffle', 'previous', 'back', 'play', 'forward', 'next', 'repeat'] as const;
export type Control = (typeof CONTROLS)[number];
export const PLAYER_BUTTONS = ['devices', 'lyrics', 'speed', 'sleep', 'jam', 'queue'] as const;
export const SPREADS = ['between', 'around', 'center', 'left', 'right'] as const;

export const ROW_LEFT = ['number', 'cover'] as const;
export const ROW_TEXT = ['title', 'artist', 'album', 'year', 'genre', 'duration', 'plays'] as const;
export const ROW_RIGHT = ['heart', 'rating', 'duration', 'plays', 'year', 'menu'] as const;

export const FONTS = ['app', 'serif', 'mono', 'condensed', 'casual', 'script'] as const;
export const SHADOWS = ['none', 'soft', 'hard', 'glow'] as const;
export const SCREENS_MOVE = ['app', 'fade', 'slide', 'rise', 'none'] as const;

type Of<T extends readonly unknown[]> = T[number];

export interface TextLook {
  size?: number;
  weight?: number;
  spacing?: number;
  upper?: boolean;
  italic?: boolean;
  font?: Of<typeof FONTS>;
  color?: string;
}

export interface PartLook {
  background?: string;
  corners?: number;
  border?: number;
  borderColor?: string;
  shadow?: Of<typeof SHADOWS>;
}

export interface Advanced {
  sizes?: { space?: number; side?: number; icons?: number; navHeight?: number; navIcon?: number; navText?: number };
  text?: Partial<Record<TextRole, TextLook>>;
  parts?: Partial<Record<PartName, PartLook>>;
  /** An icon of the app by its name, and the one to draw instead. */
  icons?: Record<string, string>;
  player?: {
    controls?: Control[];
    spread?: Of<typeof SPREADS>;
    gap?: number;
    playSize?: number;
    skipSize?: number;
    smallSize?: number;
    buttons?: Of<typeof PLAYER_BUTTONS>[];
    buttonSize?: number;
    titleSize?: number;
    artistSize?: number;
  };
  rows?: {
    left?: Of<typeof ROW_LEFT>[];
    lines?: Of<typeof ROW_TEXT>[][];
    right?: Of<typeof ROW_RIGHT>[];
    separator?: string;
    cover?: number;
    padding?: number;
  };
  motion?: { speed?: number; screens?: Of<typeof SCREENS_MOVE> };
  lyrics?: {
    size?: number;
    weight?: number;
    align?: 'left' | 'center';
    upper?: boolean;
    color?: string;
    rest?: string;
  };
}

export const NO_ADVANCED: Advanced = {};

type Raw = Record<string, unknown>;
type Reader = (v: unknown) => unknown;

const HEX = /^#[0-9a-f]{6}$/i;
const obj = (v: unknown): Raw => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Raw) : {});

const num = (min: number, max: number, step = 1): Reader => (v) =>
  typeof v === 'number' && Number.isFinite(v)
    ? Math.round(Math.min(max, Math.max(min, v)) / step) * step
    : undefined;
const bool: Reader = (v) => (typeof v === 'boolean' ? v : undefined);
const color: Reader = (v) => (typeof v === 'string' && HEX.test(v) ? v.toUpperCase() : undefined);
const oneOf = (of: readonly string[]): Reader => (v) => (of.includes(v as string) ? v : undefined);
const someOf = (of: readonly string[]): Reader => (v) =>
  Array.isArray(v) ? [...new Set(v.filter((x) => of.includes(x as string)))] : undefined;

/** The keys that read well, and nothing at all when none does. */
function read(v: unknown, keys: Record<string, Reader>): Raw | undefined {
  const r = obj(v);
  const out: Raw = {};
  for (const [key, reader] of Object.entries(keys)) {
    if (!Object.prototype.hasOwnProperty.call(r, key)) continue;
    const got = reader(r[key]);
    if (got !== undefined) out[key] = got;
  }
  return Object.keys(out).length > 0 ? out : undefined;
}

const group = (keys: Record<string, Reader>): Reader => (v) => read(v, keys);

const WEIGHT = num(100, 900, 100);

const textLook = (role: TextRole): Reader =>
  group({
    // Twice as big at most: past that no row of the app holds it.
    size: num(8, ROLE_SIZES[role] * 2),
    weight: WEIGHT,
    spacing: num(-2, 8, 0.5),
    upper: bool,
    italic: bool,
    font: oneOf(FONTS),
    color,
  });

const PART = group({
  background: color,
  corners: num(0, 60),
  border: num(0, 6),
  borderColor: color,
  shadow: oneOf(SHADOWS),
});

const lines: Reader = (v) => {
  if (!Array.isArray(v)) return undefined;
  const words = someOf(ROW_TEXT);
  const out = v.map((l) => words(Array.isArray(l) ? l : [l]) as string[]).filter((l) => l.length > 0).slice(0, 4);
  return out.length > 0 ? out : undefined;
};

/** Without the play button there is no way to stop what plays. */
const controls: Reader = (v) => {
  const list = someOf(CONTROLS)(v) as string[] | undefined;
  if (!list) return undefined;
  return list.includes('play') ? list : [...list, 'play'];
};

const ICON = /^[a-z][a-z0-9-]{0,39}$/;
const icons: Reader = (v) => {
  const out: Record<string, string> = {};
  for (const [from, to] of Object.entries(obj(v)).slice(0, 200)) {
    if (ICON.test(from) && typeof to === 'string' && ICON.test(to)) out[from] = to;
  }
  return Object.keys(out).length > 0 ? out : undefined;
};

const each = <K extends string>(names: readonly K[], reader: (name: K) => Reader) =>
  group(Object.fromEntries(names.map((n) => [n, reader(n)])));

const SCHEMA: Record<keyof Advanced, Reader> = {
  sizes: group({
    space: num(50, 180),
    side: num(4, 40),
    icons: num(70, 150),
    navHeight: num(44, 90),
    navIcon: num(16, 40),
    navText: num(8, 16),
  }),
  text: each(TEXT_ROLES, textLook),
  parts: each(PART_NAMES, () => PART),
  icons,
  player: group({
    controls,
    spread: oneOf(SPREADS),
    gap: num(0, 60),
    playSize: num(40, 130),
    skipSize: num(18, 64),
    smallSize: num(14, 48),
    buttons: someOf(PLAYER_BUTTONS),
    buttonSize: num(16, 40),
    titleSize: num(12, 48),
    artistSize: num(10, 32),
  }),
  rows: group({
    left: someOf(ROW_LEFT),
    lines,
    right: someOf(ROW_RIGHT),
    separator: (v) => (typeof v === 'string' && v.length > 0 ? v.slice(0, 5) : undefined),
    cover: num(24, 96),
    padding: num(0, 32),
  }),
  motion: group({ speed: num(0, 300), screens: oneOf(SCREENS_MOVE) }),
  lyrics: group({
    size: num(14, 60),
    weight: WEIGHT,
    align: oneOf(['left', 'center']),
    upper: bool,
    color,
    rest: color,
  }),
};

/** The `advanced` block of a file; what is unknown or makes no sense is left out. */
export function parseAdvanced(raw: unknown): Advanced {
  return (read(raw, SCHEMA) ?? {}) as Advanced;
}

/** The icon to draw for `name`: the one of the theme, in the same weight. */
export function iconIn(icons: Record<string, string> | undefined, name: string, exists: (name: string) => boolean): string {
  if (!icons) return name;
  const own = (key: string) => (Object.prototype.hasOwnProperty.call(icons, key) ? icons[key] : undefined);
  const exact = own(name);
  if (exact) return exists(exact) ? exact : name;
  const base = name.replace(/-outline$/, '');
  const other = base === name ? undefined : own(base);
  if (!other) return name;
  if (exists(`${other}-outline`)) return `${other}-outline`;
  return exists(other) ? other : name;
}
