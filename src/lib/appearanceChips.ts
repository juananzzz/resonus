/**
 * The chips of Settings › Appearance, and the settings each one holds, by their English label (the key their translations go by).
 *
 * As with `playerChips`: a search result carries the label of the setting it
 * found (`?focus=`), and the screen opens the chip that holds it.
 * `test/appearanceChips.test.ts` checks every setting the search knows on that
 * screen is under a chip.
 */
export type AppearanceChip = 'theme' | 'background' | 'accent' | 'font' | 'lists' | 'album' | 'corners' | 'gestures' | 'custom';

export const APPEARANCE_CHIPS: { key: AppearanceChip; label: string; settings: string[] }[] = [
  { key: 'theme', label: 'Theme', settings: ['Light from', 'Dark from', 'Pure black'] },
  { key: 'custom', label: 'Custom themes', settings: ['Import theme', 'Share theme', 'Remove theme'] },
  { key: 'background', label: 'Background', settings: ['Change photo', 'Blur', 'Intensity'] },
  { key: 'accent', label: 'Accent color', settings: ['Use the system colors'] },
  { key: 'font', label: 'Font', settings: ['Text size', 'Remove custom font'] },
  {
    key: 'lists',
    label: 'Lists',
    settings: ['Density', 'Show artwork', 'Show song duration', 'Show rating', 'Show explicit tag', 'Show description', 'Playlist cover color'],
  },
  {
    key: 'album',
    label: 'Album pages',
    settings: ['Album version', 'Show artist photo', 'Show disc titles', 'Show genres', 'Full-bleed album artwork', 'Blurred cover background', 'Cover color'],
  },
  { key: 'corners', label: 'Corners', settings: ['Covers', 'Rest of the app'] },
  { key: 'gestures', label: 'Gestures', settings: ['Swipe right', 'Swipe left'] },
];

/** The chip a search result's setting is under, read in English or on screen. */
export function appearanceChipForSetting(
  label: string | undefined,
  translate: (english: string) => string,
): AppearanceChip | undefined {
  if (!label) return undefined;
  // The chip's own name too: the search finds the chips by it.
  const is = (english: string) => translate(english) === label || english === label;
  return APPEARANCE_CHIPS.find((c) => is(c.label) || c.settings.some(is))?.key;
}
