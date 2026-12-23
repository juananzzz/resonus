/** Reactive i18n bindings for the current app language. */
import { useCallback } from 'react';

import { useSettings } from '@/store/settings';
import { look, useTheme } from '@/theme';
import { labelIn } from '@/theme/layout';
import { countWord, translate, type CountKind, type Vars } from './messages';

export {
  albumsLabel,
  artistsLabel,
  countWord,
  downloadsLabel,
  episodesLabel,
  minutesLabel,
  playlistsLabel,
  secondsLabel,
  songsLabel,
} from './messages';
export type { CountKind } from './messages';

/** Translation outside components (e.g. in stores). Reads the current language. */
export function tg(text: string, vars?: Vars): string {
  return named(text, useSettings.getState().language, look().layout.labels, vars);
}

/** The text, or what the theme that is on calls it. */
function named(
  text: string,
  lang: Parameters<typeof translate>[1],
  labels: Record<string, string>,
  vars?: Vars,
): string {
  const shown = translate(text, lang, vars);
  const own = labelIn(labels, text, shown);
  return own === undefined ? shown : own.replace(/\{(\w+)\}/g, (all, key: string) => String(vars?.[key] ?? all));
}

export type TFunction = (text: string, vars?: Vars) => string;

/** Reactive hook: returns `t` bound to the current language. */
export function useT(): TFunction {
  const lang = useSettings((s) => s.language);
  useTheme();
  const { labels } = look().layout;
  return useCallback((text: string, vars?: Vars) => named(text, lang, labels, vars), [lang, labels]);
}

/** `countWord`, bound to the current language. */
export function useCountWord(): (kind: CountKind, n: number) => string {
  const lang = useSettings((s) => s.language);
  return useCallback((kind: CountKind, n: number) => countWord(kind, n, lang), [lang]);
}
