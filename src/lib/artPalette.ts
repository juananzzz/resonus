/**
 * The colours of everything the app draws itself: radio posters, folders, the
 * station's dial. Five that carry it, like inks on an old gig poster, and the
 * ones that go with them. The accent starts as the mint, and from
 * there it is whoever uses the app who picks.
 */
export const art = {
  navy: '#17324D',
  cream: '#F7EAD0',
  mustard: '#FFB52E',
  brick: '#E8502A',
  /** The one the app comes in, as its accent. */
  mint: '#35C2A5',

  // Lighter company, for paper a photo is printed on.
  teal: '#2E8B7A',
  rose: '#F6B1A3',
  tangerine: '#F68E3A',
  sage: '#93C47D',
  sky: '#8CCBE8',
  blue: '#4377BC',
  lilac: '#BDA5EB',
  sand: '#F1E1C0',

  // Deep, for a background behind something bright, or for writing on paper.
  forest: '#1F5B4C',
  lagoon: '#1B5563',
  plum: '#4B3266',
  wine: '#7A2E3B',
  olive: '#535A24',
  ink: '#10242B',
  bark: '#3A1A10',
} as const;
