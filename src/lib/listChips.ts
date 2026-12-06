/**
 * The chips of Settings › Appearance › Lists and albums, and the settings
 * each one holds, by their English label (the key their translations go by).
 *
 * As with `playerChips`: a search result carries the label of the setting it
 * found (`?focus=`), and the screen opens the chip that holds it.
 * `test/listChips.test.ts` checks every setting the search knows on that
 * screen is under a chip.
 */
export type ListChip = 'lists' | 'album' | 'corners' | 'gestures';

export const LIST_CHIPS: { key: ListChip; label: string; settings: string[] }[] = [
  {
    key: 'lists',
    label: 'Lists',
    settings: ['Show artwork', 'Show song duration', 'Show rating', 'Show explicit tag', 'Show description'],
  },
  {
    key: 'album',
    label: 'Album pages',
    settings: ['Show artist photo', 'Show disc titles', 'Show genres', 'Full-bleed album artwork'],
  },
  { key: 'corners', label: 'Corners', settings: ['Covers', 'Rest of the app'] },
  { key: 'gestures', label: 'Gestures', settings: ['Swipe right', 'Swipe left'] },
];

/** The chip a search result's setting is under, read in English or on screen. */
export function listChipForSetting(
  label: string | undefined,
  translate: (english: string) => string,
): ListChip | undefined {
  if (!label) return undefined;
  return LIST_CHIPS.find((c) => c.settings.some((s) => translate(s) === label || s === label))?.key;
}
