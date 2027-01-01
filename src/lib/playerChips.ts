/**
 * The chips of Settings › Player, in the order of the player top to bottom,
 * then what is not on it, and the settings each one holds, by their English
 * label (the key their translations go by).
 *
 * The labels are what a search result carries (`?focus=`): the screen opens
 * the chip that holds the setting it was asked for. `test/playerChips.test.ts`
 * checks that every setting the search knows on this screen is under a chip,
 * so a new one cannot land where a result would not find it.
 */
export type PlayerChip =
  | 'background'
  | 'cover'
  | 'animated'
  | 'elements'
  | 'controls'
  | 'mini'
  | 'queue'
  | 'lyrics';

export const PLAYER_CHIPS: { key: PlayerChip; label: string; settings: string[] }[] = [
  { key: 'background', label: 'Background', settings: ['Full-bleed artwork', 'Player background', 'Fit cover art'] },
  { key: 'cover', label: 'Cover art', settings: ['Cover style', 'Animate cover style', 'On cover tap', 'On cover double tap'] },
  {
    key: 'animated',
    label: 'Animated covers',
    settings: [
      'Show animated covers',
      'No animated covers on mobile data',
      'Animated covers server',
      'Where animated covers play',
      'Clips in the app too',
      'Animated cover frame rate',
    ],
  },
  {
    key: 'elements',
    label: 'Elements',
    settings: ['Progress bar', 'Show album & year', 'Show quality label', 'Show rating', 'Scroll long titles', 'Show artist card'],
  },
  {
    key: 'controls',
    label: 'Buttons',
    settings: [
      'Swap favorite and menu',
      'Skip buttons',
      'Keep paused when skipping',
      'Previous button',
      'Arrangement',
      'Name the headphones or speaker',
    ],
  },
  {
    key: 'mini',
    label: 'Mini player',
    settings: ['Colored mini player', 'Mini player blur', 'Pill-shaped mini player', 'Show progress bar', 'Buttons next to play'],
  },
  { key: 'queue', label: 'Queue', settings: ['Show previous tracks'] },
  {
    key: 'lyrics',
    label: 'Lyrics',
    settings: [
      'Lyrics source',
      'Providers',
      'Lyrics size',
      'Lyrics weight',
      'Lyrics alignment',
      'Blur inactive lyrics',
      'Show lyrics card',
      'Lyrics card background',
      'Lyrics background',
    ],
  },
];

/**
 * The chip a search result's setting is under. `translate` turns each
 * English label into the one on screen, which is what the result carries.
 */
export function chipForSetting(
  label: string | undefined,
  translate: (english: string) => string,
): PlayerChip | undefined {
  if (!label) return undefined;
  // The chip's own name too: the search finds the chips by it.
  const is = (english: string) => translate(english) === label || english === label;
  return PLAYER_CHIPS.find((c) => is(c.label) || c.settings.some(is))?.key;
}
