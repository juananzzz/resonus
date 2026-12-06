/**
 * Soft abstract pictures, blurred washes of colour with nothing in them to
 * recognise. The settings previews use them as sample covers when nothing is
 * playing, and every radio wears one as its background.
 *
 * Each comes with its average colour, measured off the file: what a radio's
 * page is tinted with, so the header melts into the list in the picture's own
 * colour instead of one worked out from somewhere else.
 */
export interface AbstractArt {
  source: number;
  color: string;
}

export const ABSTRACT_ART: readonly AbstractArt[] = [
  { source: require('@/assets/images/preview-cover.jpg'), color: '#60466E' },
  { source: require('@/assets/images/preview-cover-ocean.jpg'), color: '#2892C6' },
  { source: require('@/assets/images/preview-cover-sunset.jpg'), color: '#D6785B' },
  { source: require('@/assets/images/preview-cover-forest.jpg'), color: '#389B6A' },
  { source: require('@/assets/images/preview-cover-rose.jpg'), color: '#BB5171' },
  { source: require('@/assets/images/preview-cover-mint.jpg'), color: '#579AA6' },
  { source: require('@/assets/images/preview-cover-ember.jpg'), color: '#AC511D' },
  { source: require('@/assets/images/preview-cover-dusk.jpg'), color: '#9476C6' },
];

/** The `i`th picture, going round the set. */
export function abstractArtAt(i: number): AbstractArt {
  const n = ABSTRACT_ART.length;
  return ABSTRACT_ART[((i % n) + n) % n];
}

/** Always the same picture for the same key (a radio's seed artist), spread
 *  evenly over the set. */
export function abstractArtFor(key: string): AbstractArt {
  let h = 0;
  for (let i = 0; i < key.length; i++) h = (h * 31 + key.charCodeAt(i)) | 0;
  return abstractArtAt(Math.abs(h));
}
