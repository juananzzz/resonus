/**
 * Resonus visual theme.
 *
 * Two palettes — the dark one the app was built around, and a light one — plus
 * an accent that can be picked in Settings › Theme. Both are chosen at runtime,
 * so nothing here can be a constant that a `StyleSheet.create` copies once at
 * import time; that is what `themed()` and `useTheme()` below are for.
 *
 * The shape of it:
 *
 *  - `colors` is a single mutable object, rewritten in place by `applyThemeMode`
 *    and `applyAccents`.
 *    Anything reading `colors.text` while rendering gets the current value.
 *  - `themed(c => ({…}))` replaces `StyleSheet.create` and returns an object
 *    whose entries are rebuilt when the theme changes. It stays a plain module
 *    constant, so it can still be exported and used outside a component.
 *  - `useTheme()` subscribes a component to those changes. It is the only part
 *    that has to be remembered per file: the values above are always current,
 *    but React still has to be told to paint again. Same idea as `useT()` for
 *    the language.
 */
import { useSyncExternalStore } from 'react';
import { Appearance, AppState, Platform } from 'react-native';
import type { ImageStyle, TextStyle, ViewStyle } from 'react-native';

import { setTextScale, setThemeFont } from '@/lib/appFont';
import { ROLE_SIZES, TEXT_ROLES, type PartName, type TextRole } from './advanced';
import { BASE_THEME, alpha, cornersOf, isLight, lineOf, themeGreys, type CustomTheme } from './custom';

/** The accent the app comes in: its icon's green. */
export const DEFAULT_ACCENT = '#1DB954';

/** No colour at all: white, and black in the light appearance. */
export const PLAIN_ACCENT = '#FFFFFF';

/** The two appearances. Dark is what the app has always looked like. */
export type ThemeMode = 'dark' | 'light';

export function isThemeMode(value: unknown): value is ThemeMode {
  return value === 'dark' || value === 'light';
}

/**
 * What the setting holds, which is not the same question as which appearance is
 * on screen: `system` is a standing instruction to keep asking Android,
 * `schedule` one to keep looking at the clock, and the other two are answers.
 */
export type ThemePreference = ThemeMode | 'system' | 'schedule';

export function isThemePreference(value: unknown): value is ThemePreference {
  return value === 'system' || value === 'schedule' || isThemeMode(value);
}

/**
 * Every colour the app is allowed to name. Anything not in here is a literal
 * in one screen, and a literal is what stops working the moment the background
 * behind it changes.
 */
export interface Palette {
  /** Page background. Opaque always: what covers something is painted with it. */
  background: string;
  /**
   * The ground of a screen: `background`, or nothing at all when a photo or a
   * colour is drawn behind the screens (see `Backdrop`).
   */
  page: string;
  /** `surface` for a box that sits on the page and covers nothing: over a
   *  backdrop it lets it through. */
  card: string;
  /** The navigation bar: the page's colour in the dark, the cards' in light. */
  bar: string;
  /** The same for `surfaceHighlight`. */
  cardHighlight: string;
  /** Cards and rows sitting on the background. */
  surface: string;
  /** A surface a step further forward: inputs, chips, pressed rows. */
  surfaceHighlight: string;
  /** Hairlines between rows and around boxes. */
  border: string;
  /** Primary text and icons. */
  text: string;
  /** Secondary text: subtitles, values on the right of a settings row. */
  textSecondary: string;
  /** Muted text: descriptions, disabled icons, placeholders. */
  textMuted: string;
  /**
   * The two times under the progress bar, on the player and on the lyrics
   * screen. A step from the greys towards white and short of it: over artwork
   * the muted greys sit too far back to be read at a glance, and full white
   * glares out of the screen beside the cover.
   */
  textTime: string;
  /** The accent, for fills (play button, active dot, switch track). */
  accent: string;
  /** The accent is black or white, so it says nothing by colour: what only the
   *  accent marks needs something else too (see `markedText` and `OnDot`). */
  accentPlain: boolean;
  /** The knob of a switch that is on. */
  knobOn: string;
  /** The accent while pressed. */
  accentPressed: string;
  /**
   * The accent exactly as it was picked, undimmed. For the surfaces that stay
   * dark in both appearances — the snackbar, anything over artwork — where the
   * light theme's darkened accent would be the one that cannot be read.
   */
  accentVivid: string;
  /**
   * The app's own green, independent of whatever accent is picked. The login
   * screen uses it, because there the accent may still be the one belonging to
   * a profile that is not open yet. Darkened for the light appearance by the
   * same rule as the accent.
   */
  brand: string;
  /** Text and icons drawn on an accent (or `brand`) fill. */
  onAccent: string;
  /** Text and icons drawn on a `text`-coloured fill (the white pill buttons). */
  onInverse: string;
  /**
   * The floating dark bar: the toast and the multi-select bar. Dark in both
   * appearances, the way a snackbar is everywhere — it is a strip of something
   * else laid over the screen, and matching the page is what makes it read as
   * part of it.
   */
  snackbar: string;
  /** Text and icons on `snackbar`. */
  onSnackbar: string;
  /** Full-screen scrim behind a sheet that slides up from the bottom. */
  backdrop: string;
  /**
   * The same scrim, one step darker, for what asks you to decide rather than
   * to choose: a dialog, the pad that nudges a slider, the update prompt. Two
   * values and not one because a sheet is dismissed by looking away from it and
   * a dialog is not, and the darker room is what says so before reading a word.
   */
  backdropStrong: string;
  /**
   * Scrim laid over artwork so text on top of it stays readable. Dark in both
   * appearances on purpose: what it has to cover is a cover, not the theme.
   */
  scrim: string;
  /** Text over artwork (and over `scrim`), for the same reason. */
  onArtwork: string;
  /**
   * Veil over a cover that is in the library but not on this device. Unlike
   * `scrim` this one does follow the appearance: it has to read as "faded",
   * and what fades a cover is a wash of the page behind it.
   */
  veil: string;
  /** A translucent lift over a surface: progress tracks, selected rows. */
  highlight: string;
  /**
   * Wash laid over the blurred cover the player and the lyrics screen can use
   * as a backdrop, so the page's own text still reads on it. Dark under the
   * dark appearance, pale under the light one — the opposite way round from
   * `scrim`, because here what goes on top is ordinary text and not white.
   */
  coverWash: string;
  /**
   * Flat backdrop of the player with no cover colour ("Plain"). Under the dark
   * appearances it is the page's own background, set in `rebuild` so it follows
   * the shade picked and pure black (#259): it used to be a fixed grey a step
   * away from the page, which stayed bluish over every other shade. The light
   * appearance keeps its own.
   */
  playerPlain: string;
  /** The unfilled part of the player's and the lyrics screen's slider, which
   *  lie over artwork or its tint rather than over the page. */
  mediaTrack: string;
  /**
   * The part of a switch or slider track that is not filled. Its own colour
   * rather than `border`: a hairline can afford to be nearly invisible and a
   * control that says whether a setting is on cannot.
   */
  control: string;
  /** The knob of a switch or slider. White in both, as the platform draws it. */
  knob: string;
  /** Drop shadows (paired with the per-use opacity). */
  shadow: string;
  /** Destructive actions. */
  danger: string;
}

/** The colours each appearance sets; the accent-derived ones come from `rebuild`. */
type BasePalette = Omit<
  Palette,
  'accent' | 'accentPlain' | 'knobOn' | 'accentPressed' | 'accentVivid' | 'onAccent' | 'brand' | 'page' | 'bar' | 'card' | 'cardHighlight'
>;

/** The dark appearance, on greys with a touch of blue: a neutral grey reads flat. */
const DARK: BasePalette = {
  background: '#141619',
  surface: '#1E2026',
  surfaceHighlight: '#2A2C33',
  border: '#2B2D34',
  text: '#FFFFFF',
  textSecondary: '#A0A3AB',
  textMuted: '#72757D',
  textTime: '#DDE0E6',
  onInverse: '#000000',
  snackbar: '#30323A',
  onSnackbar: '#FFFFFF',
  backdrop: 'rgba(0,0,0,0.5)',
  backdropStrong: 'rgba(0,0,0,0.6)',
  scrim: 'rgba(0,0,0,0.45)',
  onArtwork: '#FFFFFF',
  veil: 'rgba(20,22,25,0.6)',
  highlight: 'rgba(255,255,255,0.14)',
  coverWash: 'rgba(0,0,0,0.42)',
  // Replaced by the background of the shade in force (see `rebuild`).
  playerPlain: '#3a4042',
  mediaTrack: 'rgba(255,255,255,0.35)',
  control: '#4B4C52',
  knob: '#FFFFFF',
  shadow: '#000000',
  danger: '#E03131',
};

/**
 * The tints the greys can take (Settings › Theme › Background), in both
 * appearances: each is a set of greys with a touch of one hue. Blue is the
 * default; neutral is the plain grey from before. In light the page is
 * off-white and the cards and the navigation bar a clear step under it.
 */
export type BackgroundTint =
  | 'blue'
  | 'neutral'
  | 'purple'
  | 'green'
  | 'warm'
  | 'teal'
  | 'rose'
  | 'olive';

type TintGreys = Pick<
  BasePalette,
  | 'surface'
  | 'surfaceHighlight'
  | 'border'
  | 'control'
  | 'snackbar'
  | 'textSecondary'
  | 'textMuted'
> &
  Partial<Pick<BasePalette, 'background' | 'veil'>>;

export const BACKGROUND_TINTS: Record<BackgroundTint, { dark: TintGreys; light: TintGreys }> = {
  blue: {
    dark: {
      background: '#141619',
      surface: '#1E2026',
      surfaceHighlight: '#2A2C33',
      border: '#2B2D34',
      control: '#4B4C52',
      snackbar: '#30323A',
      veil: 'rgba(20,22,25,0.6)',
      textSecondary: '#A0A3AB',
      textMuted: '#72757D',
    },
    light: {
      background: '#F9F9FC',
      surface: '#EBEBF1',
      surfaceHighlight: '#DDDDE6',
      border: '#D9D9E1',
      control: '#B4B4BF',
      snackbar: '#303036',
      veil: 'rgba(249,249,252,0.65)',
      textSecondary: '#585862',
      textMuted: '#777782',
    },
  },
  neutral: {
    dark: {
      background: '#121212',
      surface: '#1C1C1C',
      surfaceHighlight: '#282828',
      border: '#2A2A2A',
      control: '#4A4A4A',
      snackbar: '#2E2E2E',
      veil: 'rgba(18,18,18,0.6)',
      textSecondary: '#B3B3B3',
      textMuted: '#727272',
    },
    light: {
      background: '#FAFAFA',
      surface: '#ECECEC',
      surfaceHighlight: '#DEDEDE',
      border: '#DADADA',
      control: '#B6B6B6',
      snackbar: '#303030',
      veil: 'rgba(250,250,250,0.65)',
      textSecondary: '#595959',
      textMuted: '#787878',
    },
  },
  purple: {
    dark: {
      background: '#17141C',
      surface: '#211D27',
      surfaceHighlight: '#2E2935',
      border: '#302B37',
      control: '#4F4B55',
      snackbar: '#34303B',
      veil: 'rgba(23,20,28,0.6)',
      textSecondary: '#A7A1B0',
      textMuted: '#78727F',
    },
    light: {
      background: '#F8F5FB',
      surface: '#EBE5F1',
      surfaceHighlight: '#DED6E7',
      border: '#D8D0E1',
      control: '#B9B1C2',
      snackbar: '#332E3A',
      veil: 'rgba(248,245,251,0.65)',
      textSecondary: '#5C5666',
      textMuted: '#7C7583',
    },
  },
  green: {
    dark: {
      background: '#131815',
      surface: '#1C221E',
      surfaceHighlight: '#28302A',
      border: '#2A322C',
      control: '#4A514C',
      snackbar: '#2F3731',
      veil: 'rgba(19,24,21,0.6)',
      textSecondary: '#9FA8A2',
      textMuted: '#717A74',
    },
    light: {
      background: '#F4F8F6',
      surface: '#E5EDE8',
      surfaceHighlight: '#D6E1DA',
      border: '#D0DBD4',
      control: '#AFBAB3',
      snackbar: '#2E3531',
      veil: 'rgba(244,248,246,0.65)',
      textSecondary: '#525D56',
      textMuted: '#727C76',
    },
  },
  warm: {
    dark: {
      background: '#181512',
      surface: '#221E1A',
      surfaceHighlight: '#2F2A25',
      border: '#312C27',
      control: '#504C47',
      snackbar: '#36312B',
      veil: 'rgba(24,21,18,0.6)',
      textSecondary: '#AAA39B',
      textMuted: '#7B746D',
    },
    light: {
      background: '#FAF6F2',
      surface: '#F0E9E2',
      surfaceHighlight: '#E3D9CF',
      border: '#DCD2C7',
      control: '#BDB3A9',
      snackbar: '#36302A',
      veil: 'rgba(250,246,242,0.65)',
      textSecondary: '#605850',
      textMuted: '#7F776F',
    },
  },
  teal: {
    dark: {
      background: '#141C1B',
      surface: '#1D2726',
      surfaceHighlight: '#293534',
      border: '#2B3736',
      control: '#4B5554',
      snackbar: '#303B3A',
      veil: 'rgba(20,28,27,0.6)',
      textSecondary: '#A1B0AF',
      textMuted: '#727F7E',
    },
    light: {
      background: '#F5FBFA',
      surface: '#E4F0EF',
      surfaceHighlight: '#D4E4E3',
      border: '#CEDEDD',
      control: '#AFBFBE',
      snackbar: '#2E3A39',
      veil: 'rgba(245,251,250,0.65)',
      textSecondary: '#546463',
      textMuted: '#738180',
    },
  },
  rose: {
    dark: {
      background: '#1C1417',
      surface: '#271D20',
      surfaceHighlight: '#35292D',
      border: '#372B2F',
      control: '#554B4E',
      snackbar: '#3B3034',
      veil: 'rgba(28,20,23,0.6)',
      textSecondary: '#B0A1A6',
      textMuted: '#7F7276',
    },
    light: {
      background: '#FBF5F7',
      surface: '#F2E6EA',
      surfaceHighlight: '#E6D6DB',
      border: '#E0CFD5',
      control: '#C1B1B7',
      snackbar: '#3A2E32',
      veil: 'rgba(251,245,247,0.65)',
      textSecondary: '#66565B',
      textMuted: '#84767B',
    },
  },
  olive: {
    dark: {
      background: '#1A1C14',
      surface: '#24271D',
      surfaceHighlight: '#323529',
      border: '#34372B',
      control: '#52554B',
      snackbar: '#383B30',
      veil: 'rgba(26,28,20,0.6)',
      textSecondary: '#ACB0A1',
      textMuted: '#7C7F72',
    },
    light: {
      background: '#F9FBF5',
      surface: '#EDF0E4',
      surfaceHighlight: '#E0E4D4',
      border: '#D9DDCC',
      control: '#BBC0AF',
      snackbar: '#373A2E',
      veil: 'rgba(249,251,245,0.65)',
      textSecondary: '#5F6353',
      textMuted: '#7E8173',
    },
  },
};

/**
 * The dark appearance on true black, for OLED screens ("Pure black" in
 * Settings › Theme). Everything that is not the page steps down with it, so
 * cards and chips keep the same distance from the background they had.
 */
const BLACK: BasePalette = {
  ...DARK,
  textSecondary: '#B3B3B3',
  textMuted: '#727272',
  textTime: '#E2E4E8',
  background: '#000000',
  surface: '#0C0C0C',
  surfaceHighlight: '#1C1C1C',
  border: '#1E1E1E',
  snackbar: '#222222',
  veil: 'rgba(0,0,0,0.6)',
  control: '#434343',
};

/**
 * The light appearance.
 *
 * Not the dark one inverted: white cards on a white page disappear, so the
 * page is the lighter of the two and the cards sit slightly under it, which is
 * the way round every light music app does it. The greys are spaced so
 * `textSecondary` and `textMuted` still read as two different things against
 * the page (6.7:1 and 4.2:1), and `danger` is darkened until it
 * clears 4.5:1 there, which the dark theme's version does not.
 */
const LIGHT: BasePalette = {
  background: '#F9F9FC',
  surface: '#EBEBF1',
  surfaceHighlight: '#DDDDE6',
  border: '#D9D9E1',
  text: '#111113',
  textSecondary: '#585862',
  textMuted: '#777782',
  textTime: '#6E6E78',
  onInverse: '#FFFFFF',
  snackbar: '#303036',
  onSnackbar: '#FFFFFF',
  backdrop: 'rgba(0,0,0,0.35)',
  backdropStrong: 'rgba(0,0,0,0.45)',
  scrim: 'rgba(0,0,0,0.45)',
  onArtwork: '#FFFFFF',
  veil: 'rgba(249,249,252,0.65)',
  highlight: 'rgba(0,0,0,0.08)',
  coverWash: 'rgba(255,255,255,0.5)',
  playerPlain: '#E6E9EC',
  mediaTrack: 'rgba(0,0,0,0.26)',
  control: '#B4B4BF',
  knob: '#FFFFFF',
  shadow: '#000000',
  danger: '#C22727',
};

/** Parses `#rrggbb` into its three channels. Returns null for anything else. */
function channels(hex: string): [number, number, number] | null {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) return null;
  const n = parseInt(m[1], 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function toHex(r: number, g: number, b: number): string {
  const to = (x: number) => Math.round(Math.min(Math.max(x, 0), 255)).toString(16).padStart(2, '0');
  return `#${to(r)}${to(g)}${to(b)}`;
}

/** Darkens a hex color (~14% by default) for the "pressed" state. */
function darken(hex: string, amount = 0.14): string {
  const ch = channels(hex);
  if (!ch) return hex;
  return toHex(ch[0] * (1 - amount), ch[1] * (1 - amount), ch[2] * (1 - amount));
}

/**
 * `hex` at zero opacity, for the clear end of a gradient. Not 'transparent':
 * that is transparent black, and Android blends through it, so a fade to
 * white passes through a grey band on the way.
 */
export function transparentOf(hex: string): string {
  return /^#[0-9a-f]{6}$/i.test(hex) ? `${hex}00` : 'transparent';
}

/** Mixes a hex color toward white. */
function lighten(hex: string, amount: number): string {
  const ch = channels(hex);
  if (!ch) return hex;
  return toHex(...(ch.map((c) => c + (255 - c) * amount) as [number, number, number]));
}

/** WCAG relative luminance. */
function luminance(hex: string): number {
  const ch = channels(hex);
  if (!ch) return 0;
  const [r, g, b] = ch.map((c) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** WCAG contrast ratio between two opaque colors. */
function contrast(a: string, b: string): number {
  const la = luminance(a);
  const lb = luminance(b);
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}

/**
 * Darkens `hex` in small steps until it reads against `bg`, or gives up; on a
 * dark `bg`, lightens it instead.
 *
 * Every accent in the picker is a vivid colour chosen to sit on near-black; on
 * white the same green is 2.6:1, which is a colour you can see but not a colour
 * you can read. Rather than keeping a second hand-picked palette for the light
 * theme (twelve more values to maintain, and nothing to stop them drifting),
 * the light accent is derived from the one the user chose. The palette already
 * clears 4.5:1 on every dark background, so on dark only a custom colour moves.
 */
function readableOn(hex: string, bg: string, ratio = 4.5): string {
  const onDark = luminance(bg) < 0.2;
  let out = hex;
  for (let i = 0; i < 12 && contrast(out, bg) < ratio; i++) {
    out = onDark ? lighten(out, 0.1) : darken(out, 0.1);
  }
  return out;
}

/**
 * `hex` as the ground of the whole app: the colour itself when the page's text
 * reads on it, and otherwise the nearest shade of it where it does.
 */
export function groundOf(hex: string): string {
  const light = themeMode() === 'light';
  let out = hex;
  for (let i = 0; i < 40 && contrast(colors.textSecondary, out) < 3.5; i++) {
    out = light ? lighten(out, 0.06) : darken(out, 0.06);
  }
  return out;
}

/**
 * The live palette. Rewritten in place by `rebuild` so that anything holding
 * a reference to it — including code outside React — always reads the current
 * appearance.
 */
export const colors: Palette = {
  ...DARK,
  page: DARK.background,
  bar: DARK.background,
  card: DARK.surface,
  cardHighlight: DARK.surfaceHighlight,
  accent: DEFAULT_ACCENT,
  accentPlain: false,
  knobOn: DARK.knob,
  accentPressed: darken(DEFAULT_ACCENT),
  accentVivid: DEFAULT_ACCENT,
  brand: DEFAULT_ACCENT,
  onAccent: '#000000',
};

let currentMode: ThemeMode = 'dark';
/** The one the settings ask for; a theme somebody made brings its own. */
let askedMode: ThemeMode = 'dark';
// One accent per appearance. They are two choices and not one: a colour that
// sings on near-black can be the one that dies on white, and the picker in
// Settings is where each is made.
let darkAccent = DEFAULT_ACCENT;
let lightAccent = DEFAULT_ACCENT;
let pureBlack = false;
let tint: BackgroundTint = 'blue';
let backdrop = false;

/** Which appearance is active right now (for code outside a component). */
export function themeMode(): ThemeMode {
  return currentMode;
}

// ---------------------------------------------------------------------------
// Change notification
// ---------------------------------------------------------------------------

let version = 0;
const listeners = new Set<() => void>();

function getVersion(): number {
  return version;
}

/** Calls back on every change of theme, for what is no component. */
export function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/**
 * The theme somebody made that is on (Settings › Appearance › My themes), null
 * when the app wears its own look. While it is on, the settings it covers wait.
 */
let custom: CustomTheme | null = null;

/** The shapes in force: the ones of the theme that is on, or the app's own. */
export function look(): CustomTheme {
  return custom ?? BASE_THEME;
}

/** Whether a theme somebody made is on. */
export function hasCustomTheme(): boolean {
  return custom !== null;
}

/** Android's own families; iOS has others by other names. */
const FAMILIES: Record<CustomTheme['font'], string | undefined> = {
  app: undefined,
  serif: Platform.OS === 'ios' ? 'Georgia' : 'serif',
  mono: Platform.OS === 'ios' ? 'Menlo' : 'monospace',
  condensed: Platform.OS === 'ios' ? 'AvenirNextCondensed-Regular' : 'sans-serif-condensed',
  casual: Platform.OS === 'ios' ? 'ChalkboardSE-Regular' : 'casual',
  script: Platform.OS === 'ios' ? 'SnellRoundhand' : 'cursive',
};

/** The system family a theme's font is. */
export function familyOf(font: CustomTheme['font']): string | undefined {
  return FAMILIES[font];
}

/** Puts a theme on, or takes it off (null), and repaints the app. */
export function applyCustomTheme(theme: CustomTheme | null): void {
  custom = theme;
  Object.assign(radius, theme ? cornersOf(theme.corners) : borderStyle === 'round' ? RADIUS_ROUND : RADIUS_POINTIER);
  // Square, a chip and a card have the same corner: a hair apart, so a style
  // still says which of the two it is (`partOfStyle`).
  if (theme && radius.pill < 900) radius.pill += 0.01;
  themedOnce ||= theme !== null;
  applyMeasures(theme);
  setThemeFont(theme ? FAMILIES[theme.font] : undefined);
  currentMode = theme ? (isLight(theme) ? 'light' : 'dark') : askedMode;
  rebuild();
}

/** The gaps and the type sizes of the theme that is on, or the app's own. */
function applyMeasures(theme: CustomTheme | null): void {
  const { sizes, text } = theme?.advanced ?? {};
  const share = (sizes?.space ?? 100) / 100;
  for (const key of Object.keys(SPACING) as (keyof typeof SPACING)[]) spacing[key] = Math.round(SPACING[key] * share);
  if (sizes?.side !== undefined) spacing.lg = sizes.side;
  TEXT_ROLES.forEach((role, i) => {
    // A hair apart from any other number, so a style says which step it is
    // even when a theme gives two of them the same size.
    fontSize[STEP_OF[role]] = text ? (text[role]?.size ?? ROLE_SIZES[role]) + (i + 1) / 10_000 : ROLE_SIZES[role];
  });
}

const STEP_OF = { tiny: 'xs', small: 'sm', normal: 'md', heading: 'lg', title: 'xl', huge: 'xxl' } as const;

/** What the theme that is on says of one part of the app, over everything else. */
export function partLook(name: PartName): ViewStyle | null {
  const part = custom?.advanced.parts?.[name];
  if (!custom || !part) return null;
  const out: ViewStyle = {};
  if (part.background) out.backgroundColor = part.background;
  if (part.corners !== undefined) out.borderRadius = part.corners;
  if (part.border !== undefined) out.borderWidth = part.border;
  if (part.border || part.borderColor) out.borderColor = part.borderColor ?? lineOf(custom);
  if (part.shadow) out.boxShadow = shadowOf(part.shadow, custom);
  return out;
}

function shadowOf(shadow: CustomTheme['shadow'], theme: CustomTheme): string | undefined {
  if (shadow === 'soft') return `0px 4px 14px ${alpha(theme.text, 0.16)}`;
  if (shadow === 'hard') return `4px 4px 0px ${theme.text}`;
  if (shadow === 'glow') return `0px 0px 14px ${alpha(theme.accent, 0.45)}`;
  return undefined;
}

/** Which part of the app a box is, by how it is painted. */
function partOfStyle(s: ViewStyle): PartName | null {
  if (s.borderTopLeftRadius && s.borderTopRightRadius && s.borderRadius === undefined) return s.backgroundColor ? 'sheet' : null;
  if (s.borderRadius === undefined) return null;
  const pill = s.borderRadius === radius.pill;
  if (s.backgroundColor === colors.accent) {
    // Dots and progress bars are filled with it too, and are no buttons.
    return typeof s.height === 'number' && s.height < 24 ? null : 'button';
  }
  if (s.backgroundColor === colors.surfaceHighlight) {
    if (typeof s.height === 'number' && s.height < 20) return null;
    return pill ? 'chip' : 'box';
  }
  return s.backgroundColor === colors.surface && !pill ? 'card' : null;
}

/** A sheet's corners are its two upper ones. */
function partStyle(name: PartName): ViewStyle | null {
  const look = partLook(name);
  if (!look || name !== 'sheet' || look.borderRadius === undefined) return look;
  const { borderRadius: corner, ...rest } = look;
  return { ...rest, borderTopLeftRadius: corner, borderTopRightRadius: corner };
}

/** The letters of one step of the scale, as the theme that is on wants them. */
function textStyle(s: TextStyle, theme: CustomTheme): TextStyle | null {
  const { text } = theme.advanced;
  const role = text && TEXT_ROLES.find((r) => fontSize[STEP_OF[r]] === s.fontSize);
  if (!role) return null;
  const own = text[role];
  const out: TextStyle = {};
  if (typeof s.lineHeight === 'number') out.lineHeight = s.lineHeight * ((own?.size ?? ROLE_SIZES[role]) / ROLE_SIZES[role]);
  if (!own) return out;
  if (own.weight !== undefined) out.fontWeight = String(own.weight) as TextStyle['fontWeight'];
  if (own.spacing !== undefined) out.letterSpacing = own.spacing;
  if (own.upper !== undefined) out.textTransform = own.upper ? 'uppercase' : 'none';
  if (own.italic !== undefined) out.fontStyle = own.italic ? 'italic' : 'normal';
  if (own.font) out.fontFamily = FAMILIES[own.font];
  const plain = s.color === colors.text || s.color === colors.textSecondary || s.color === colors.textMuted;
  if (own.color && plain) out.color = own.color;
  return out;
}

/** The size of an icon in the theme that is on. */
export function iconSize(size: number): number {
  const share = custom?.advanced.sizes?.icons;
  return share ? Math.round((size * share) / 100) : size;
}

/** How a screen comes in, when the theme that is on has a say. */
export function screenMove(): 'fade' | 'slide_from_right' | 'fade_from_bottom' | 'none' | undefined {
  const move = custom?.advanced.motion?.screens;
  if (!move || move === 'app') return undefined;
  return ({ fade: 'fade', slide: 'slide_from_right', rise: 'fade_from_bottom', none: 'none' } as const)[move];
}

/** The palette of the theme that is on. */
function rebuildCustom(theme: CustomTheme): void {
  const light = isLight(theme);
  const greys = themeGreys(theme);
  const clear = theme.ground !== 'flat';
  Object.assign(colors, light ? LIGHT : DARK, greys, {
    page: clear ? 'transparent' : greys.background,
    card: greys.surface,
    cardHighlight: greys.surfaceHighlight,
    accent: theme.accent,
    accentPressed: darken(theme.accent),
    accentVivid: theme.accent,
    brand: light ? readableOn(DEFAULT_ACCENT, LIGHT.background) : DEFAULT_ACCENT,
  });
}

/** The line and the shadow of a card in the theme that is on. */
export function cardEdge(): ViewStyle {
  if (!custom) return {};
  const line = lineOf(custom);
  const out: ViewStyle = custom.border > 0 ? { borderWidth: custom.border, borderColor: line } : {};
  const cast = shadowOf(custom.shadow, custom);
  if (cast) out.boxShadow = cast;
  return out;
}

/** What a row of cards leaves round them, so the list does not cut what they cast. */
export function shadowRoom(): number {
  return custom && custom.shadow !== 'none' && custom.cards === 'boxed' ? 16 : 0;
}

/**
 * The part of a theme no palette carries: the line round the cards, what they
 * cast and how headings are set. Every sheet of the app goes through `themed`,
 * so it is put on here, by what a style is for, instead of in each screen.
 */
function dressed<T extends NamedStyles<T> | NamedStyles<any>>(sheet: T, theme: CustomTheme): T {
  const edge = cardEdge();
  const headFamily = theme.headingFont === 'same' ? undefined : FAMILIES[theme.headingFont];
  const out: Record<string, unknown> = {};
  const { parts, text } = theme.advanced;
  for (const [name, value] of Object.entries(sheet)) {
    const s = value as ViewStyle & TextStyle;
    if (typeof s.fontSize === 'number') {
      const heading = s.fontSize >= fontSize.lg && s.color === colors.text;
      const base = heading
        ? {
            ...s,
            ...(headFamily ? { fontFamily: headFamily } : null),
            ...(theme.headings === 'upper'
              ? { textTransform: 'uppercase', letterSpacing: 1.5, fontSize: s.fontSize * 0.86 }
              : null),
          }
        : s;
      const own = text ? textStyle(s, theme) : null;
      out[name] = own ? { ...base, ...own } : base;
      continue;
    }
    const lined = s.backgroundColor === colors.surface && s.borderRadius !== undefined && s.borderWidth === undefined;
    const base = lined ? { ...s, ...edge } : s;
    const part = parts ? partOfStyle(s) : null;
    const own = part ? partStyle(part) : null;
    out[name] = own ? { ...base, ...own } : base;
  }
  return out as T;
}

/** Whether a custom theme has been on since the app opened. */
let themedOnce = false;

/**
 * A border of zero where there is none. On Android, taking `borderWidth` away
 * from a view that clips leaves it clipping everything it holds, so a theme
 * with borders that is switched off would leave its cards empty.
 */
function lineless<T extends NamedStyles<T> | NamedStyles<any>>(sheet: T): T {
  const out: Record<string, unknown> = {};
  for (const [name, value] of Object.entries(sheet)) {
    const s = value as ViewStyle & TextStyle;
    // Only what a theme may draw a border on (see `dressed`): a zero in a style
    // that just tweaks another would take that one's border away.
    const box =
      s.fontSize === undefined && s.borderWidth === undefined && s.backgroundColor !== undefined && s.borderRadius !== undefined;
    out[name] = box ? { borderWidth: 0, ...s } : value;
  }
  return out as T;
}

/** Rebuilds `colors` from the current mode + accent and wakes everyone up. */
function rebuild(): void {
  if (custom) {
    rebuildCustom(custom);
    version += 1;
    for (const listener of listeners) listener();
    return;
  }
  const light = currentMode === 'light';
  const base = light
    ? { ...LIGHT, ...BACKGROUND_TINTS[tint].light }
    : pureBlack
      ? BLACK
      : { ...DARK, ...BACKGROUND_TINTS[tint].dark };
  const picked = light ? lightAccent : darkAccent;
  // On white the accent has to be dark enough to read as text; on near-black
  // a palette colour is already fine as picked, and a dark custom one is
  // lifted. `onAccent` follows from that: black on the vivid accent, white on
  // the darkened one.
  const plain = picked.toUpperCase() === PLAIN_ACCENT;
  const accent = plain ? base.text : readableOn(picked, light ? base.surface : base.background);
  Object.assign(colors, base, backdrop ? overBackdrop(base, light) : {
    page: base.background,
    card: base.surface,
    cardHighlight: base.surfaceHighlight,
  }, {
    bar: light ? base.surface : base.background,
    // See `playerPlain`: the page itself under the dark appearances.
    playerPlain: light ? base.playerPlain : base.background,
    accent,
    accentPlain: plain,
    knobOn: plain && !light ? '#6B6E78' : base.knob,
    accentPressed: darken(accent),
    accentVivid: picked,
    brand: light ? readableOn(DEFAULT_ACCENT, base.surface) : DEFAULT_ACCENT,
    onAccent: light ? '#FFFFFF' : '#000000',
  });
  version += 1;
  for (const listener of listeners) listener();
}

/** How a title says it is the one playing, or a choice the one taken. */
export function markedText(): TextStyle {
  return colors.accentPlain ? { color: colors.accent, fontWeight: '700' } : { color: colors.accent };
}

/** Hot-swaps both accents (accent + its "pressed" variant). Both at once, so
 *  there is never a moment where one appearance holds a colour the setting
 *  no longer says. */
export function applyAccents(dark: string, light: string): void {
  darkAccent = dark;
  lightAccent = light;
  rebuild();
}

/** True black instead of dark grey, whenever the appearance is dark. */
export function applyPureBlack(on: boolean): void {
  if (on === pureBlack) return;
  pureBlack = on;
  rebuild();
}

/** The tint of the greys, dark and light; true black ignores it. */
export function applyBackgroundTint(next: BackgroundTint): void {
  if (next === tint) return;
  tint = next;
  rebuild();
}

/** What changes with a picture or a colour behind the screens: the boxes let
 *  it through, and the greys of the text come forward to be read on it. */
function overBackdrop(base: BasePalette, light: boolean): Partial<Palette> {
  const nearer = light ? darken : lighten;
  return {
    page: 'transparent',
    card: light ? 'rgba(255,255,255,0.5)' : 'rgba(255,255,255,0.07)',
    cardHighlight: light ? 'rgba(0,0,0,0.08)' : 'rgba(255,255,255,0.13)',
    textSecondary: nearer(base.textSecondary, 0.3),
    textMuted: nearer(base.textMuted, 0.35),
  };
}

/** Whether something is drawn behind the screens (see `Backdrop`). */
export function applyBackdrop(on: boolean): void {
  if (on === backdrop) return;
  backdrop = on;
  rebuild();
}

/** Hot-swaps the whole appearance. */
function applyThemeMode(mode: ThemeMode): void {
  askedMode = mode;
  if (custom) return;
  currentMode = mode;
  // iOS styles the keyboard, alerts and sheets from the window, which follows
  // the device unless pinned to the app's appearance.
  if (Platform.OS === 'ios' && currentPref !== 'system') Appearance.setColorScheme(mode);
  rebuild();
}

let systemWatch: { remove: () => void } | null = null;

/** The appearance the device is in, or dark when it will not say. */
function systemMode(): ThemeMode {
  return Appearance.getColorScheme() === 'light' ? 'light' : 'dark';
}

// The `schedule` preference: light from one hour, dark from another.
let lightFrom = 7;
let darkFrom = 21;
let scheduleTimer: ReturnType<typeof setTimeout> | null = null;
let scheduleWatch: { remove: () => void } | null = null;

function scheduledMode(now: Date): ThemeMode {
  if (lightFrom === darkFrom) return 'dark';
  const h = now.getHours() + now.getMinutes() / 60;
  const light = lightFrom < darkFrom ? h >= lightFrom && h < darkFrom : h >= lightFrom || h < darkFrom;
  return light ? 'light' : 'dark';
}

/** Milliseconds from `now` to the next of the two hours. */
function untilNextSwitch(now: Date): number {
  let best = Infinity;
  for (const hour of [lightFrom, darkFrom]) {
    const at = new Date(now);
    at.setHours(hour, 0, 0, 0);
    if (at.getTime() <= now.getTime()) at.setDate(at.getDate() + 1);
    best = Math.min(best, at.getTime() - now.getTime());
  }
  return best;
}

/** Puts the scheduled appearance on screen and waits for the next change. A
 *  timer does not run while the app is in the background, so coming back to
 *  the foreground checks the clock again as well. */
function followSchedule(): void {
  if (scheduleTimer) clearTimeout(scheduleTimer);
  const now = new Date();
  const next = scheduledMode(now);
  if (next !== askedMode) applyThemeMode(next);
  // A second late, so the timer never lands just before the hour.
  scheduleTimer = setTimeout(followSchedule, untilNextSwitch(now) + 1000);
}

function stopWatching(): void {
  systemWatch?.remove();
  systemWatch = null;
  scheduleWatch?.remove();
  scheduleWatch = null;
  if (scheduleTimer) clearTimeout(scheduleTimer);
  scheduleTimer = null;
}

let currentPref: ThemePreference = 'dark';

/**
 * Picks the appearance and, on `system` or `schedule`, keeps picking it: the
 * listener is what makes the app follow a device switching to night without
 * being reopened, and the timer what makes it follow the clock.
 *
 * Android only tells anyone what it is set to when the app declares
 * `userInterfaceStyle: "automatic"` (app.json). Pinned to `dark`, the launcher
 * calls `setDefaultNightMode(MODE_NIGHT_YES)` and from then on the system
 * answers dark forever, so on a build older than that one `system` is a third
 * way of choosing dark.
 */
export function applyThemePreference(pref: ThemePreference): void {
  currentPref = pref;
  stopWatching();
  if (pref === 'system') {
    // Unpinned first, or `systemMode()` would read back the pinned value.
    if (Platform.OS === 'ios') Appearance.setColorScheme('unspecified');
    systemWatch = Appearance.addChangeListener(() => {
      // Only on a real change: every rebuild hands out new style objects, and
      // Android repeats this event for things that are not the appearance.
      const next = systemMode();
      if (next !== askedMode) applyThemeMode(next);
    });
    applyThemeMode(systemMode());
  } else if (pref === 'schedule') {
    scheduleWatch = AppState.addEventListener('change', (state) => {
      if (state === 'active') followSchedule();
    });
    followSchedule();
  } else {
    applyThemeMode(pref);
  }
}

/** The two hours of the `schedule` preference (0–23). */
export function applyThemeSchedule(light: number, dark: number): void {
  lightFrom = light;
  darkFrom = dark;
  if (currentPref === 'schedule') followSchedule();
}

// ---------------------------------------------------------------------------
// Themed stylesheets
// ---------------------------------------------------------------------------

type NamedStyles<T> = { [P in keyof T]: ViewStyle | TextStyle | ImageStyle };

/**
 * `StyleSheet.create` that survives a theme change.
 *
 * Same call shape, one extra argument: the factory receives the palette, and
 * naming that parameter `colors` is what lets a sheet be converted without
 * touching a single line inside it. What comes back is not the object the
 * factory built but one whose entries are getters, so each style is looked up
 * when it is used and comes from the palette in force at that moment. The
 * container itself never changes identity, which is why an exported sheet
 * (`settingsStyles`) can still be imported anywhere.
 *
 * Each rebuild produces new style objects, and that matters: React Native
 * short-circuits its prop diff when a style prop is the same reference as last
 * render, so a sheet mutated in place would never repaint. Within one theme the
 * references are stable, so re-renders stay as cheap as they were.
 */
export function themed<T extends NamedStyles<T> | NamedStyles<any>>(
  factory: (palette: Palette) => T & NamedStyles<any>,
): T {
  const make = (): T => {
    const sheet: T = custom ? dressed(factory(colors) as T, custom) : factory(colors);
    return themedOnce ? lineless(sheet) : sheet;
  };
  let built = make();
  let builtVersion = version;
  const current = (): T => {
    if (builtVersion !== version) {
      built = make();
      builtVersion = version;
    }
    return built;
  };
  const sheet = {} as T;
  for (const key of Object.keys(built) as (keyof T)[]) {
    Object.defineProperty(sheet, key, {
      enumerable: true,
      get: () => current()[key],
    });
  }
  return sheet;
}

/**
 * Subscribes a component to the theme, and hands back the live palette.
 *
 * Colours are already current wherever they are read from — this is what makes
 * React read them again. A component that shows any themed colour needs it,
 * whether it reads `colors.x` inline or through a `themed()` sheet; without it
 * the screen keeps the appearance it was last painted in, which for a stack
 * that stays mounted behind you means until you visit it again.
 */
export function useTheme(): Palette {
  useSyncExternalStore(subscribe, getVersion, getVersion);
  return colors;
}

/**
 * The same subscription, for the handful of places that have to branch on the
 * appearance rather than just read a colour out of it: the status bar's icons,
 * and the tint taken from a cover, which is a dark tone under the dark theme
 * and a pale one under the light.
 */
export function useThemeMode(): ThemeMode {
  useSyncExternalStore(subscribe, getVersion, getVersion);
  return currentMode;
}

const SPACING = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32 };

/** The gaps in force. A theme can stretch them (`applyMeasures`), so what is
 *  worked out from one when a file loads keeps the app's own. */
export const spacing = { ...SPACING };

/**
 * The corners, from the smallest control to the biggest surface.
 *
 * Read them as a ladder rather than as numbers: `sm` is a badge or a bar,
 * `md` a row or a small cover, `lg` a card, `xl` the panels that take up half
 * the screen, `xxl` the sheets that rise over it, and `pill` anything meant to
 * be a capsule or a circle (a large radius on a square box is one, which is
 * why there is no separate `circle`).
 *
 * The whole ladder went up a step in August 2026: it used to top out at 16 and
 * almost everything in the app sat on 8, which reads flat next to anything
 * drawn in the last few years.
 *
 * Which ladder is drawn is a setting (Appearance > Border radius): `round`
 * keeps this one, `pointier` steps down and goes flat on the big surfaces
 * (4/8/12, then 12). The object below is rewritten in place when it changes,
 * the way `colors` is: anything reading `radius.md` while rendering gets the
 * current step, and `themed()` styles rebuild with it.
 */
/**
 * Which corner ladder the app draws.
 */
export type BorderStyle = 'round' | 'pointier';

/** This ladder: sm 6, md 10, lg 16, xl 24, sheets 32. */
const RADIUS_ROUND = { sm: 6, md: 10, lg: 16, xl: 24, xxl: 32, pill: 999 };

/**
 * The padding of a chip, the pills that filter and switch views. A little
 * over the spacing it used to take (4 and 12), so a chip is some 32 points
 * tall instead of 26 and a thumb lands on it rather than beside it.
 */
export const CHIP_PAD_V = 7;
export const CHIP_PAD_H = 14;
/** The flatter ladder: 4/8/12, then 12 everywhere but pills. */
const RADIUS_POINTIER = { sm: 4, md: 8, lg: 12, xl: 12, xxl: 12, pill: 999 };

export interface RadiusScale {
  sm: number;
  md: number;
  lg: number;
  xl: number;
  /** A sheet rising from the bottom, and anything else that owns the screen. */
  xxl: number;
  pill: number;
}

/** The corner ladder in force. Rewritten in place by `applyBorderStyle`. */
export const radius: RadiusScale = { ...RADIUS_ROUND };

/** The ladder `radius` currently draws. Read live by the helpers below. */
let borderStyle: BorderStyle = 'round';

/**
 * Swaps the corner ladder for the whole app and repaints everyone reading
 * it (same wake-up as a theme change: `themed()` styles rebuild, subscribed
 * components paint again).
 */
export function applyBorderStyle(style: BorderStyle): void {
  borderStyle = style;
  if (!custom) Object.assign(radius, style === 'round' ? RADIUS_ROUND : RADIUS_POINTIER);
  rebuild();
}

/**
 * Settings › Appearance › Text size: hands the factor to the text wrapper and
 * repaints everyone, the same wake-up as a theme change, so the rows that are
 * memoised and only listen to the theme pick it up too.
 */
export function applyTextScale(scale: number): void {
  setTextScale(scale);
  rebuild();
}

/**
 * A value that differs between the two ladders by more than the ladder step:
 * `round` with Round, `pointy` with Pointier. Reads the live style, so `themed()` styles (rebuilt on
 * every theme wake-up, which a style switch triggers) follow it with no
 * subscription. Pass ladder steps, not numbers, so both stay in scale.
 */
export function restyled(round: number, pointy: number): number {
  return borderStyle === 'round' ? round : pointy;
}

/**
 * The type scale, from the smallest label to the biggest heading.
 *
 * Read it as a ladder, the way `radius` is read: `xs` is a badge or a caption,
 * `sm` the second line of a row, `md` the first one, `lg` a section heading,
 * `xl` a screen's title bar, `xxl` the big heading a screen or a record opens
 * with.
 *
 * There is nothing between 24 and 32 on purpose. Three tab headings used to
 * carry a hand-written 30, which is two points off `xxl` and reads as the same
 * size to everybody who is not measuring: a step nobody can see is not a step,
 * it is a second name for one that already exists.
 */
export const fontSize: Record<(typeof STEP_OF)[TextRole], number> = {
  xs: ROLE_SIZES.tiny,
  sm: ROLE_SIZES.small,
  md: ROLE_SIZES.normal,
  lg: ROLE_SIZES.heading,
  xl: ROLE_SIZES.title,
  xxl: ROLE_SIZES.huge,
};

/**
 * Fixed line heights for one-line text set side by side, at what Roboto gives
 * the Latin alphabet on its own. A title in Japanese or with an emoji falls
 * back to a font with a taller line, so one such card in a shelf made the whole
 * shelf taller than the next, and the page below it shifted.
 */
export const lineHeight = {
  xs: 16,
  sm: 16.5,
} as const;

/**
 * Letter spacing for headings, tighter the bigger they are: at these
 * sizes the default spacing reads loose, and pulling it in is most of what
 * makes a title look current. Body text keeps the font's own.
 */
export const tracking = {
  heading: -0.1,
  title: -0.3,
  display: -0.3,
} as const;

/**
 * How dim a row is that you can see but cannot play: an offline song whose
 * download was deleted, an episode whose file went. One value, so a song
 * row, an episode card, a shelf row and a settings row dim alike — and a
 * surface that dims something else (a disabled action, a swatch) says so
 * itself rather than borrowing this.
 */
export const DIM_OPACITY = 0.4;

/**
 * How wide a bottom sheet is allowed to get.
 *
 * A phone never reaches it, so nothing moves there. On a tablet it is what
 * keeps a list of six actions from being stretched across 1280 points, which
 * is a menu you read by turning your head (#131). The sheets pair it with
 * `alignSelf: 'center'` instead of pinning themselves to both edges.
 */
export const SHEET_MAX_WIDTH = 560;

/** Height of the tab bar (not including the bottom safe area). */
export const TAB_BAR_HEIGHT = 60;

/** The same bar on a screen too short for it, names beside the icons (#131). */
export const TAB_BAR_HEIGHT_COMPACT = 44;

/** The optional pill shape of the navigation bar and the MiniPlayer. */
export const PILL_RADIUS = 32;
/** How far a pill-shaped navigation bar floats from the screen's edges. */
export const PILL_MARGIN = 8;

/** Approximate height of the floating MiniPlayer (44px artwork + padding). */
export const MINI_PLAYER_HEIGHT = 60;

/** Air between the MiniPlayer and the navigation bar, so it floats. */
export const MINI_PLAYER_GAP = spacing.xs;

/**
 * Fixed bottom spacing for screen lists WITHOUT a tab bar: the MiniPlayer
 * floats at the bottom and this gap clears it with extra margin.
 *
 * On tab screens (Home, Search, Library) the MiniPlayer stacks on top of the
 * tab bar, so they additionally need the actual bottom safe area (which varies
 * between gesture nav vs. 3-button nav); those screens use
 * `useScreenBottomPadding()`, not this constant.
 */
export const SCREEN_BOTTOM_PADDING = 140;
