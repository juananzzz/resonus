/**
 * Minimal reactive i18n. The ENGLISH text is the key; each extra language has
 * its JSON dictionary in `locales/` (English key → translation).
 * `useT()` returns a `t` function bound to the current language (from the
 * settings store), so changing the language re-renders and translates on the
 * fly.
 *
 * To add a new language: a single row in `src/i18n/languages.ts` (the single
 * source of truth for languages) plus its `locales/<code>.json`. If its plural
 * rule is not binary, add its forms in `PLURALS` and its function in
 * `PLURAL_RULE`. See the guide in TRANSLATING.md. English is the key;
 * untranslated strings fall back to it.
 */
import { useCallback } from 'react';

import { useSettings } from '@/store/settings';
import { DICTIONARIES, type Language } from './languages';

type Vars = Record<string, string | number>;

function translate(text: string, lang: Language, vars?: Vars): string {
  const table = DICTIONARIES[lang];
  // Optional per-context disambiguation: a key may carry a "::context" suffix
  // (e.g. "About::artist", "About::app") so a language that needs different
  // words per use can override just that one; any language that doesn't only
  // defines the base key ("About") and every use falls back to it. English (the
  // source) only ever needs the base. Never surface the raw suffixed key.
  const sep = text.indexOf('::');
  const base = sep === -1 ? text : text.slice(0, sep);
  let out = table?.[text] ?? table?.[base] ?? base;
  if (vars) {
    for (const key of Object.keys(vars)) {
      out = out.split(`{${key}}`).join(String(vars[key]));
    }
  }
  return out;
}

/** Translation outside components (e.g. in stores). Reads the current language. */
export function tg(text: string, vars?: Vars): string {
  return translate(text, useSettings.getState().language, vars);
}

export type TFunction = (text: string, vars?: Vars) => string;

/** Reactive hook: returns `t` bound to the current language. */
export function useT(): TFunction {
  const lang = useSettings((s) => s.language);
  return useCallback((text: string, vars?: Vars) => translate(text, lang, vars), [lang]);
}

/**
 * Per-language plural forms for counters. English ('en') is mandatory
 * (fallback); the rest are optional. Each language provides as many forms as
 * its rule uses (see `PLURAL_RULE`): 2 for en/es/ca/de (one/other), 3 for
 * languages like Russian (one/few/many).
 */
const PLURALS: Record<string, Partial<Record<Language, string[]>>> = {
  song: { es: ['canción', 'canciones'], en: ['song', 'songs'], de: ['Titel', 'Titel'], ca: ['cançó', 'cançons'], ru: ['композиция', 'композиции', 'композиций'], it: ['canzone', 'canzoni'], uk: ['пісня', 'пісні', 'пісень'], pl: ['utwór', 'utwory', 'utworów'], sv: ['låt', 'låtar'], 'pt-BR': ['música', 'músicas'], tr: ['şarkı', 'şarkılar'], fr: ['morceau', 'morceaux'], ro: ['melodie', 'melodii', 'de melodii'] },
  album: { es: ['álbum', 'álbumes'], en: ['album', 'albums'], de: ['Album', 'Alben'], ca: ['àlbum', 'àlbums'], ru: ['альбом', 'альбома', 'альбомов'], it: ['album', 'album'], uk: ['альбом', 'альбоми', 'альбомів'], pl: ['album', 'albumy', 'albumów'], sv: ['album', 'album'], 'pt-BR': ['álbum', 'álbuns'], tr: ['albüm', 'albümler'], fr: ['album', 'albums'], ro: ['album', 'albume', 'de albume'] },
  playlist: { es: ['lista', 'listas'], en: ['playlist', 'playlists'], de: ['Playlist', 'Playlists'], ca: ['llista', 'llistes'], ru: ['плейлист', 'плейлиста', 'плейлистов'], it: ['playlist', 'playlist'], uk: ['плейлист', 'плейлисти', 'плейлистів'], pl: ['playlista', 'playlisty', 'playlist'], sv: ['spellista', 'spellistor'], 'pt-BR': ['playlist', 'playlists'], tr: ['çalma listesi', 'çalma listeleri'], fr: ['playlist', 'playlists'], ro: ['playlist', 'playlisturi', 'de playlisturi'] },
  artist: { es: ['artista', 'artistas'], en: ['artist', 'artists'], ca: ['artista', 'artistes'], uk: ['виконавець', 'виконавці', 'виконавців'], pl: ['artysta', 'artyści', 'artystów'], sv: ['artist', 'artister'], 'pt-BR': ['artista', 'artistas'], tr: ['müzisyen', 'müzisyenler'], fr: ['artiste', 'artistes'], ro: ['artist', 'artiști', 'de artiști'] },
  episode: { es: ['episodio', 'episodios'], en: ['episode', 'episodes'], ca: ['episodi', 'episodis'], uk: ['епізод', 'епізоди', 'епізодів'], pl: ['odcinek', 'odcinki', 'odcinków'], sv: ['avsnitt', 'avsnitt'], 'pt-BR': ['episódio', 'episódios'], tr: ['bölüm', 'bölümler'], fr: ['épisode', 'épisodes'], ro: ['episod', 'episoade', 'de episoade'] },
  download: { es: ['descarga', 'descargas'], en: ['download', 'downloads'], ca: ['baixada', 'baixades'], ro: ['descărcare', 'descărcări', 'de descărcări'] },
  second: { en: ['second', 'seconds'], es: ['segundo', 'segundos'], ca: ['segon', 'segons'], de: ['Sekunde', 'Sekunden'], fr: ['seconde', 'secondes'], it: ['secondo', 'secondi'], pl: ['s', 's', 's'], 'pt-BR': ['segundo', 'segundos'], ro: ['secundă', 'secunde', 'de secunde'], ru: ['сек.', 'сек.', 'сек.'], sv: ['sekund', 'sekunder'], tr: ['saniye', 'saniye'], uk: ['с', 'с', 'с'], 'zh-CN': ['秒', '秒'] },
  minute: { en: ['minute', 'minutes'], es: ['minuto', 'minutos'], ca: ['minut', 'minuts'], de: ['Minute', 'Minuten'], fr: ['minute', 'minutes'], it: ['minuto', 'minuti'], pl: ['minuta', 'minuty', 'minut'], 'pt-BR': ['minuto', 'minutos'], ro: ['minut', 'minute', 'de minute'], ru: ['мин.', 'мин.', 'мин.'], sv: ['min', 'min'], tr: ['dakika', 'dakika'], uk: ['хв', 'хв', 'хв'], 'zh-CN': ['分钟', '分钟'] },
  play: { en: ['play', 'plays'], es: ['escucha', 'escuchas'], ca: ['escolta', 'escoltes'], ro: ['redare', 'redări', 'de redări'] },
  'full day': { en: ['full day', 'full days'], es: ['día entero', 'días enteros'], ca: ['dia sencer', 'dies sencers'], ro: ['zi întreagă', 'zile întregi', 'de zile întregi'] },
};

/**
 * Per-language plural rule: given `n`, returns the form index in PLURALS.
 * Languages not listed here use the binary rule (one / other), correct for
 * en/es/ca/de. To add one with more forms, register its function here and
 * provide its forms in PLURALS.
 */
const PLURAL_RULE: Partial<Record<Language, (n: number) => number>> = {
  // Russian (CLDR): 3 forms [one, few, many]. one 1,21,31… · few 2–4,22–24… ·
  // many 0,5–20,25… (11–14 fall into many due to exceptions).
  ru: (n) => {
    const d = n % 10;
    const c = n % 100;
    if (d === 1 && c !== 11) return 0;
    if (d >= 2 && d <= 4 && (c < 12 || c > 14)) return 1;
    return 2;
  },
  // Polish (CLDR): 3 forms [one, few, many].
  pl: (n) => {
    const d = n % 10;
    const c = n % 100;
    if (d === 1 && c !== 11) return 0;
    if (d >= 2 && d <= 4 && (c < 12 || c > 14)) return 1;
    return 2;
  },
  // Ukrainian (CLDR): 3 forms [one, few, many].
  uk: (n) => {
    const d = n % 10;
    const c = n % 100;
    if (d === 1 && c !== 11) return 0;
    if (d >= 2 && d <= 4 && (c < 12 || c > 14)) return 1;
    return 2;
  },
  // Romanian (CLDR): 3 forms [one, few, other]. one 1 · few 0, 2 to 19 and
  // 101 to 119 · other 20 to 100, 120 and up. The "other" form carries the
  // "de" Romanian puts between a number from 20 up and its noun ("20 de
  // melodii"), since the count is written as `${n} ${form}`.
  ro: (n) => {
    const c = n % 100;
    if (n === 1) return 0;
    if (n === 0 || (c >= 1 && c <= 19)) return 1;
    return 2;
  },
};

function pluralIndex(lang: Language, n: number): number {
  const rule = PLURAL_RULE[lang];
  return rule ? rule(n) : n === 1 ? 0 : 1;
}

export type CountKind = keyof typeof PLURALS;

/** The word alone, for a count written apart from it ("1,203" in bold, then "plays"). */
export function countWord(kind: CountKind, n: number, lang: Language): string {
  const forms = PLURALS[kind][lang] ?? PLURALS[kind].en!;
  // Clamp in case the rule asks for an index that language didn't fill in.
  return forms[Math.min(pluralIndex(lang, n), forms.length - 1)];
}

/** `countWord`, bound to the current language. */
export function useCountWord(): (kind: CountKind, n: number) => string {
  const lang = useSettings((s) => s.language);
  return useCallback((kind: CountKind, n: number) => countWord(kind, n, lang), [lang]);
}

function countLabel(kind: CountKind, n: number, lang: Language, shown = String(n)): string {
  return `${shown} ${countWord(kind, n, lang)}`;
}

/** "N song/songs" (or equivalent) per language. */
/** `shown` is the number as written, when the caller formats it (thousands). */
export function songsLabel(n: number, lang: Language, shown?: string): string {
  return countLabel('song', n, lang, shown);
}

/** "N second/seconds" (or equivalent) per language. */
export function secondsLabel(n: number, lang: Language): string {
  return countLabel('second', n, lang);
}

/** "N minute/minutes" (or equivalent) per language. */
export function minutesLabel(n: number, lang: Language): string {
  return countLabel('minute', n, lang);
}

/** "N album/albums" (or equivalent) per language. */
export function albumsLabel(n: number, lang: Language, shown?: string): string {
  return countLabel('album', n, lang, shown);
}

/** "N playlist/playlists" (or equivalent) per language. */
export function playlistsLabel(n: number, lang: Language): string {
  return countLabel('playlist', n, lang);
}

/** "N artist/artists" (or equivalent) per language. */
/** `shown` is the number as written, when the caller formats it (thousands). */
export function artistsLabel(n: number, lang: Language, shown?: string): string {
  return countLabel('artist', n, lang, shown);
}

/** "N download/downloads" (or equivalent) per language. */
export function downloadsLabel(n: number, lang: Language): string {
  return countLabel('download', n, lang);
}

/** "N episode/episodes" (or equivalent) per language. */
export function episodesLabel(n: number, lang: Language): string {
  return countLabel('episode', n, lang);
}
