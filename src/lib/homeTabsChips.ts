/**
 * The chips of Settings › Home & tabs, and the settings each one holds, by
 * their English label (the key their translations go by).
 *
 * As with `playerChips`: a search result carries the label of the setting it
 * found (`?focus=`), and the screen opens the chip that holds it.
 * `test/homeTabsChips.test.ts` checks every setting the search knows on that
 * screen is under a chip.
 */
export type HomeTabsChip = 'home' | 'sections' | 'bar' | 'explore' | 'library';

export const HOME_TABS_CHIPS: { key: HomeTabsChip; label: string; settings: string[] }[] = [
  {
    key: 'home',
    label: 'Home',
    settings: [
      'Show greeting',
      'Custom greeting',
      'Playing on other devices',
      'Home buttons',
      'Home chips',
      'Quick grid',
      'Show chips',
      'Show icons',
      'Show quick grid',
      'Pin favorites',
      'Recent albums',
      'Playlists',
      'Podcasts',
      'Size',
    ],
  },
  { key: 'sections', label: 'Sections', settings: ['Home sections', 'Artist radios', 'Radios on Home'] },
  {
    key: 'bar',
    label: 'Navigation bar',
    settings: [
      'Always show the navigation bar',
      'Pill-shaped navigation bar',
      'Show tab names',
      'Navigation bar style',
      'Open the app on',
      'Haptic feedback',
    ],
  },
  { key: 'explore', label: 'Explore', settings: ['Explore sections', 'Folder browsing'] },
  { key: 'library', label: 'Your library', settings: ['Your library chips', 'Start on your playlists'] },
];

/** The chip a search result's setting is under, read in English or on screen. */
export function homeTabsChipForSetting(
  label: string | undefined,
  translate: (english: string) => string,
): HomeTabsChip | undefined {
  if (!label) return undefined;
  // The chip's own name too: the search finds the chips by it.
  const is = (english: string) => translate(english) === label || english === label;
  return HOME_TABS_CHIPS.find((c) => is(c.label) || c.settings.some(is))?.key;
}
