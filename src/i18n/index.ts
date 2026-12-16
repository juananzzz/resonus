/** Reactive i18n bindings for the current app language. */
import { useCallback } from 'react';

import { useSettings } from '@/store/settings';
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
  return translate(text, useSettings.getState().language, vars);
}

export type TFunction = (text: string, vars?: Vars) => string;

/** Reactive hook: returns `t` bound to the current language. */
export function useT(): TFunction {
  const lang = useSettings((s) => s.language);
  return useCallback((text: string, vars?: Vars) => translate(text, lang, vars), [lang]);
}

/** `countWord`, bound to the current language. */
export function useCountWord(): (kind: CountKind, n: number) => string {
  const lang = useSettings((s) => s.language);
  return useCallback((kind: CountKind, n: number) => countWord(kind, n, lang), [lang]);
}
