/**
 * A theme somebody made: what it holds, how one is read from a file, the ones
 * to start from, and the greys worked out from its few colours.
 *
 * Plain data and plain functions, with nothing of React Native in them, so a
 * theme can be a file and be tested. `theme/index` paints the app with it, and
 * docs/THEMES.md is what whoever writes one reads.
 */

import { NO_ADVANCED, parseAdvanced, type Advanced } from './advanced';
import { problemsOf, type Problem } from './check';
import { NO_LAYOUT, parseLayout, type Layout } from './layout';

export const CHOICES = {
  /** What is behind the screens. */
  ground: ['flat', 'gradient', 'glow', 'dots', 'grid', 'lines'],
  /** What a card casts. */
  shadow: ['none', 'soft', 'hard', 'glow'],
  font: ['app', 'serif', 'mono', 'condensed', 'casual', 'script'],
  /** The font of the headings; `same` follows `font`. */
  headingFont: ['same', 'serif', 'mono', 'condensed', 'casual', 'script'],
  headings: ['normal', 'upper'],
  icons: ['mixed', 'filled', 'outline'],
  cover: ['square', 'soft', 'round', 'circle', 'vinyl'],
  cards: ['plain', 'boxed'],
  nav: ['app', 'solid', 'floating'],
  navMark: ['text', 'accent', 'pill', 'dot'],
  mini: ['app', 'card', 'accent'],
  /** Album, playlist and artist pages: in the colour of the cover or the theme's. */
  pages: ['cover', 'theme'],
  playerBack: ['app', 'theme'],
  align: ['left', 'center'],
  play: ['circle', 'square', 'pill', 'outline', 'bare'],
  playColor: ['app', 'accent', 'text'],
  progress: ['app', 'thin', 'thick', 'wave', 'blocks', 'dots'],
} as const;

type Choices = { -readonly [K in keyof typeof CHOICES]: (typeof CHOICES)[K][number] };

/** The pieces the player is made of, movable up and down and hideable. */
export const PLAYER_PIECES = ['cover', 'title', 'progress', 'controls', 'buttons'] as const;
export type PlayerPiece = (typeof PLAYER_PIECES)[number];

export interface CustomTheme extends Choices {
  id: string;
  name: string;
  background: string;
  /** The second colour of a gradient, a glow or a pattern. */
  background2: string;
  surface: string;
  text: string;
  accent: string;
  /** The corner of a card, 0 to 28; the rest of the ladder follows. */
  corners: number;
  /** The line round cards and covers, 0 to 3. */
  border: number;
  /** How big the shelves' cards are, 70 to 140 per cent. */
  cardSize: number;
  /** How much of its slot the player's cover takes, 40 to 100 per cent. */
  coverSize: number;
  navLabels: boolean;
  /** The vinyl turns while it plays. */
  spin: boolean;
  order: PlayerPiece[];
  hidden: PlayerPiece[];
  /** Any of the colours worked out from the five above, by hand. */
  colors: Partial<Record<ThemeColour, string>>;
  /** What is where (`theme/layout`). */
  layout: Layout;
  /** The fine print, in no setting (`theme/advanced`). */
  advanced: Advanced;
}

/** The colours a theme can set one by one. */
export const THEME_COLOURS = [
  'surfaceHighlight', 'border', 'textSecondary', 'textMuted', 'textTime', 'onAccent', 'onInverse', 'control', 'knob',
  'line', 'nav', 'navText', 'mini', 'miniText', 'player', 'progress', 'progressTrack', 'playButton', 'playIcon',
  'snackbar', 'onSnackbar', 'danger', 'success',
] as const;
export type ThemeColour = (typeof THEME_COLOURS)[number];

/** The app as it comes, written down as a theme. */
export const BASE_THEME: CustomTheme = {
  id: 'resonus',
  name: 'Resonus',
  background: '#141619',
  background2: '#1DB954',
  surface: '#1E2026',
  text: '#FFFFFF',
  accent: '#1DB954',
  corners: 16,
  border: 0,
  cardSize: 100,
  coverSize: 100,
  navLabels: true,
  spin: true,
  order: [...PLAYER_PIECES],
  hidden: [],
  colors: {},
  layout: NO_LAYOUT,
  advanced: NO_ADVANCED,
  ground: 'flat',
  shadow: 'none',
  font: 'app',
  headingFont: 'same',
  headings: 'normal',
  icons: 'mixed',
  cover: 'soft',
  cards: 'plain',
  nav: 'app',
  navMark: 'text',
  mini: 'app',
  pages: 'cover',
  playerBack: 'app',
  align: 'left',
  play: 'circle',
  playColor: 'app',
  progress: 'app',
};

const preset = (over: Partial<CustomTheme>): CustomTheme => ({ ...BASE_THEME, ...over });

/** What there is to start from. */
export const PRESETS: CustomTheme[] = [
  preset({
    id: 'vinyl', name: 'Vinyl', background: '#1B1411', background2: '#5A2F18', surface: '#2A1F19', text: '#F6E9D8',
    accent: '#E8893A', corners: 14, ground: 'gradient', font: 'serif', cover: 'vinyl', cards: 'plain', nav: 'floating',
    navMark: 'accent', mini: 'card', pages: 'theme', playerBack: 'theme', align: 'center', playColor: 'accent', progress: 'thin',
    coverSize: 100, order: ['title', 'cover', 'progress', 'controls', 'buttons'],
  }),
  preset({
    id: 'terminal', name: 'Terminal', background: '#050805', background2: '#143314', surface: '#0B120B', text: '#8CFF8C',
    accent: '#39FF14', corners: 0, border: 1, ground: 'lines', font: 'mono', headings: 'upper', icons: 'outline',
    cover: 'square', cards: 'boxed', nav: 'solid', navMark: 'accent', mini: 'card', pages: 'theme', playerBack: 'theme', play: 'outline',
    playColor: 'accent', progress: 'blocks', coverSize: 78,
  }),
  preset({
    id: 'bubblegum', name: 'Bubblegum', background: '#FFE9F3', background2: '#C9B6FF', surface: '#FFFFFF', text: '#4B1530',
    accent: '#E0488B', corners: 26, shadow: 'soft', ground: 'gradient', font: 'casual', icons: 'filled', cover: 'circle',
    cards: 'boxed', nav: 'floating', navMark: 'pill', mini: 'accent', pages: 'theme', playerBack: 'theme', align: 'center', play: 'pill',
    playColor: 'accent', progress: 'thick', coverSize: 88, colors: { onAccent: '#FFFFFF' },
  }),
  preset({
    id: 'brutal', name: 'Brutal', background: '#FFE14D', background2: '#111111', surface: '#FFFFFF', text: '#111111',
    accent: '#FF4B2B', corners: 0, border: 3, shadow: 'hard', font: 'condensed', headings: 'upper', icons: 'filled',
    cover: 'square', cards: 'boxed', nav: 'solid', navMark: 'pill', mini: 'card', pages: 'theme', playerBack: 'theme', play: 'square',
    playColor: 'accent', progress: 'thick', coverSize: 86,
  }),
  preset({
    id: 'neon', name: 'Neon', background: '#0B0620', background2: '#7A1FFF', surface: '#160C36', text: '#EDE6FF',
    accent: '#FF3DF2', corners: 18, border: 1, shadow: 'glow', ground: 'glow', font: 'condensed', headings: 'upper',
    icons: 'outline', cover: 'round', cards: 'boxed', nav: 'floating', navMark: 'dot', mini: 'card', pages: 'theme', playerBack: 'theme',
    play: 'circle', playColor: 'accent', progress: 'wave', coverSize: 88, align: 'center',
  }),
  preset({
    id: 'paper', name: 'Paper', background: '#F4EFE4', background2: '#D9CFB8', surface: '#FBF8F1', text: '#2A251C',
    accent: '#8A3B1E', corners: 3, border: 1, ground: 'dots', font: 'serif', icons: 'outline', cover: 'square',
    cards: 'plain', nav: 'solid', navMark: 'accent', mini: 'card', pages: 'theme', playerBack: 'theme', play: 'bare', playColor: 'text',
    progress: 'thin', coverSize: 82, order: ['cover', 'progress', 'title', 'controls', 'buttons'],
  }),
  preset({
    id: 'minimal', name: 'Minimal', background: '#000000', background2: '#222222', surface: '#0E0E0E', text: '#FFFFFF',
    accent: '#FFFFFF', corners: 4, icons: 'outline', cover: 'square', nav: 'solid', navLabels: false, navMark: 'dot',
    mini: 'card', pages: 'theme', playerBack: 'theme', play: 'bare', playColor: 'text', progress: 'thin', hidden: ['buttons'],
  }),
];

/** The theme with that id, brought in or of the app's. */
export function findTheme(id: string | null | undefined, own: CustomTheme[]): CustomTheme | null {
  if (!id) return null;
  return own.find((x) => x.id === id) ?? PRESETS.find((x) => x.id === id) ?? null;
}

// ── Colour ──────────────────────────────────────────────────────────────────

const HEX = /^#[0-9a-f]{6}$/i;

const parts = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));

const hexOf = (rgb: number[]) =>
  `#${rgb.map((v) => Math.round(Math.min(255, Math.max(0, v))).toString(16).padStart(2, '0')).join('')}`.toUpperCase();

/** `a` moved towards `b`: 0 leaves it, 1 is `b`. */
export function mix(a: string, b: string, amount: number): string {
  const to = parts(b);
  return hexOf(parts(a).map((v, i) => v + (to[i] - v) * amount));
}

export function alpha(hex: string, opacity: number): string {
  const [r, g, b] = parts(hex);
  return `rgba(${r},${g},${b},${opacity})`;
}

function luminance(hex: string): number {
  const [r, g, b] = parts(hex).map((v) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function contrastOf(a: string, b: string): number {
  const [x, y] = [luminance(a), luminance(b)];
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
}

/** Black or white, whichever reads on `hex`. */
export function inkOn(hex: string): string {
  return contrastOf('#000000', hex) >= contrastOf('#FFFFFF', hex) ? '#000000' : '#FFFFFF';
}

/** Whether the theme is drawn as a pale one: which way shades, the system
 *  bars and what is taken from a cover go. */
export function isLight(theme: Pick<CustomTheme, 'background'>): boolean {
  return luminance(theme.background) > 0.3;
}

/** The least the text may stand out from what it lies on. */
const READABLE = 4.5;
/** The accent is mostly fills and icons, which need less. */
const VISIBLE = 2.5;

/** The backgrounds the text of a theme ends up on. */
function grounds(theme: CustomTheme): string[] {
  const deep = theme.ground === 'gradient' ? [mix(theme.background, theme.background2, 0.6)] : [];
  return [theme.background, theme.surface, ...deep];
}

/** What cannot be read, or null when everything can. */
export function unreadable(theme: CustomTheme): 'text' | 'accent' | null {
  if (grounds(theme).some((g) => contrastOf(theme.text, g) < READABLE)) return 'text';
  if (grounds(theme).some((g) => contrastOf(theme.accent, g) < VISIBLE)) return 'accent';
  return null;
}

/** The colours the app names, out of the five a theme picks. */
export function themeGreys(theme: CustomTheme) {
  const { background, surface, text } = theme;
  const greys = {
    background,
    surface,
    surfaceHighlight: mix(surface, text, 0.1),
    border: mix(background, text, theme.border > 0 ? 0.35 : 0.14),
    text,
    textSecondary: mix(text, background, 0.3),
    textMuted: mix(text, background, 0.46),
    textTime: mix(text, background, 0.18),
    onInverse: inkOn(text),
    veil: alpha(background, 0.6),
    highlight: alpha(text, 0.14),
    playerPlain: background,
    mediaTrack: alpha(text, 0.28),
    control: mix(surface, text, 0.24),
    onAccent: inkOn(theme.accent),
  };
  for (const key of Object.keys(theme.colors) as ThemeColour[]) {
    if (!OF_A_PIECE.has(key)) Object.assign(greys, { [key]: theme.colors[key] });
  }
  if (theme.colors.player) greys.playerPlain = theme.colors.player;
  if (theme.colors.progressTrack) greys.mediaTrack = theme.colors.progressTrack;
  return greys;
}

/** The ones that are one piece's and no colour of the palette. */
const OF_A_PIECE = new Set<ThemeColour>([
  'line', 'nav', 'navText', 'mini', 'miniText', 'player', 'progress', 'progressTrack', 'playButton', 'playIcon',
]);

/** The line of a bordered theme: the text's own colour when it is thick. */
export function lineOf(theme: CustomTheme): string {
  if (theme.colors.line) return theme.colors.line;
  return theme.border >= 2 ? theme.text : mix(theme.surface, theme.accent, 0.55);
}

/** The corner ladder that goes with the corner of a card. */
export function cornersOf(corners: number) {
  const at = (n: number) => Math.round(n);
  return {
    sm: at(corners * 0.4),
    md: at(corners * 0.65),
    lg: at(corners),
    xl: at(corners * 1.4),
    xxl: at(corners * 1.8),
    // Square means square, the chips and switches' tracks too.
    pill: corners === 0 ? 0 : corners < 6 ? corners : 999,
  };
}

// ── In and out ──────────────────────────────────────────────────────────────

export const NAME_MAX = 30;

const RANGES = { corners: [0, 28], border: [0, 3], cardSize: [70, 140], coverSize: [40, 100] } as const;

/**
 * A theme out of a file, a code or the settings, field by field: what is
 * missing or makes no sense is the app's own, so one from another version
 * still opens. Null when it is not a theme at all.
 */
export function parseTheme(raw: unknown): CustomTheme | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const r = raw as Record<string, unknown>;
  if (typeof r.background !== 'string' || !HEX.test(r.background)) return null;
  const out: Record<string, unknown> = { ...BASE_THEME };
  for (const key of ['background', 'background2', 'surface', 'text', 'accent']) {
    const v = r[key];
    if (typeof v === 'string' && HEX.test(v)) out[key] = v.toUpperCase();
  }
  for (const [key, [min, max]] of Object.entries(RANGES)) {
    const v = r[key];
    if (typeof v === 'number' && Number.isFinite(v)) out[key] = Math.round(Math.min(max, Math.max(min, v)));
  }
  for (const [key, allowed] of Object.entries(CHOICES)) {
    if ((allowed as readonly unknown[]).includes(r[key])) out[key] = r[key];
  }
  for (const key of ['navLabels', 'spin']) if (typeof r[key] === 'boolean') out[key] = r[key];
  const pieces = (v: unknown) =>
    Array.isArray(v) ? PLAYER_PIECES.filter((p) => v.includes(p)).sort((a, b) => v.indexOf(a) - v.indexOf(b)) : [];
  const order = pieces(r.order);
  // A piece this version has and the theme does not know goes at the end.
  out.order = [...order, ...PLAYER_PIECES.filter((p) => !order.includes(p))];
  out.hidden = pieces(r.hidden);
  const colors: Partial<Record<ThemeColour, string>> = {};
  if (r.colors && typeof r.colors === 'object') {
    for (const key of THEME_COLOURS) {
      const v = (r.colors as Record<string, unknown>)[key];
      if (typeof v === 'string' && HEX.test(v)) colors[key] = v.toUpperCase();
    }
  }
  out.colors = colors;
  out.layout = parseLayout(r.layout);
  out.advanced = parseAdvanced(r.advanced);
  out.id = typeof r.id === 'string' && r.id ? r.id.slice(0, 40) : newThemeId();
  out.name = typeof r.name === 'string' && r.name.trim() ? r.name.trim().slice(0, NAME_MAX) : 'Theme';
  return withWayOut(out as unknown as CustomTheme);
}

/** Under this two colours are the same one to whoever looks. */
const SEEN = 1.6;

/**
 * The theme with nothing in it that would hide the way to Settings, where it
 * is taken off: text the colour of what it lies on, or a bar with unseen icons.
 * Hard to read is up to whoever made it (`unreadable`); invisible is not.
 */
function withWayOut(theme: CustomTheme): CustomTheme {
  const out = { ...theme, colors: { ...theme.colors } };
  if (contrastOf(out.text, out.background) < SEEN) out.text = inkOn(out.background);
  if (contrastOf(out.surface, out.text) < SEEN) out.surface = mix(out.background, out.text, 0.1);
  const { parts, text } = out.advanced;
  const nav = parts?.nav?.background ?? out.colors.nav ?? out.surface;
  if (out.colors.navText && contrastOf(out.colors.navText, nav) < SEEN) delete out.colors.navText;
  if (!out.colors.navText && contrastOf(out.text, nav) < SEEN) out.colors.navText = inkOn(nav);
  const advanced = { ...out.advanced };
  if (parts) {
    advanced.parts = Object.fromEntries(
      Object.entries(parts).map(([name, part]) => {
        // These two bring an ink of their own.
        if (name === 'nav' || name === 'button' || name === 'play' || !part.background) return [name, part];
        if (contrastOf(out.text, part.background) >= SEEN) return [name, part];
        const { background: _hidden, ...rest } = part;
        return [name, rest];
      }),
    );
  }
  if (text) {
    const lies = [out.background, out.surface, ...['card', 'sheet'].map((n) => advanced.parts?.[n as 'card']?.background)];
    advanced.text = Object.fromEntries(
      Object.entries(text).map(([role, look]) => {
        if (!look.color || lies.every((g) => !g || contrastOf(look.color!, g) >= SEEN)) return [role, look];
        const { color: _hidden, ...rest } = look;
        return [role, rest];
      }),
    );
  }
  out.advanced = advanced;
  return out;
}

export function newThemeId(): string {
  return `t${Date.now().toString(36)}${Math.floor(Math.random() * 1e6).toString(36)}`;
}

/**
 * A theme as the file to share: every field, so whoever opens it sees all
 * there is to change, but the id, which is this phone's.
 */
export function themeFile(theme: CustomTheme): string {
  const { id: _id, ...rest } = theme;
  return `${JSON.stringify({ resonusTheme: 1, ...rest }, null, 2)}\n`;
}

/** The theme in a file somebody shared, new to this phone, and what of the file it does not have. */
export function readThemeFile(text: string): { theme: CustomTheme; problems: Problem[]; raw: unknown } | null {
  try {
    // Some editors leave a byte order mark in front.
    const raw: unknown = JSON.parse(text.replace(/^\uFEFF/, ''));
    const theme = parseTheme(raw);
    return theme && { theme: { ...theme, id: newThemeId() }, problems: problemsOf(raw, theme), raw };
  } catch {
    return null;
  }
}

export function themeFromFile(text: string): CustomTheme | null {
  return readThemeFile(text)?.theme ?? null;
}
