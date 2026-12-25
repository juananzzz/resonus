/**
 * The colours of everything the app draws itself: radio posters, folders, the
 * station's dial. Five that carry it, like inks on an old gig poster, and the
 * ones that go with them. The app's own accent is another matter: that one is
 * whoever uses it who picks.
 */
export const art = {
  navy: '#17324D',
  cream: '#F6E9CF',
  mustard: '#F3AE24',
  brick: '#D94A26',
  teal: '#2E8B7A',

  // Lighter company, for paper a photo is printed on.
  rose: '#F0B3A6',
  tangerine: '#EE8A3A',
  sage: '#8DB87C',
  mint: '#3BA896',
  sky: '#8FC3DB',
  blue: '#3F6FA8',
  lilac: '#B9A5DC',
  sand: '#EFE0C2',

  // Deep, for a background behind something bright, or for writing on paper.
  forest: '#1F5B4C',
  lagoon: '#1B5563',
  plum: '#4B3266',
  wine: '#7A2E3B',
  olive: '#535A24',
  ink: '#10242B',
  bark: '#3A1A10',
} as const;
