/**
 * What a release brings, as the app shows it: a few highlights, each a
 * screenshot, a title and a sentence or two, and under them every line of the
 * changelog.
 *
 * The highlights are written per release in `release-notes/<version>/`
 * (`highlights.json` and its screenshots), and the release workflow attaches
 * them to the GitHub release, so the app reads them from there by tag. A
 * release without them still has its changelog lines: the screen then shows
 * those alone, and the update prompt falls back on its dialog.
 */
import { currentVersion } from '@/lib/appUpdate';
import { parseReleaseNotes, type ReleaseNotes } from '@/lib/releaseNotes';
import { getItem, setItem } from '@/lib/storage';

/** Text in each language it was written in; English is always there. */
export type Localized = Record<string, string> & { en: string };

export interface Highlight {
  /** A URL, or a bundled image (the in-app test). */
  image: string | number;
  title: Localized;
  body: Localized;
}

export interface WhatsNew {
  version: string;
  highlights: Highlight[];
  notes?: ReleaseNotes;
}

const REPO = 'juananzzz/resonus';
const DOWNLOAD = `https://github.com/${REPO}/releases/download`;
const API = `https://api.github.com/repos/${REPO}/releases/tags`;

/** The text in the app's language, else in English. */
export function localized(text: Localized, language: string): string {
  return text[language] ?? text[language.split('-')[0]] ?? text.en;
}

/** The highlights and notes of one release, or null when it has neither. */
export async function fetchWhatsNew(version: string): Promise<WhatsNew | null> {
  const tag = `v${version}`;
  const [highlights, notes] = await Promise.all([
    fetch(`${DOWNLOAD}/${tag}/highlights.json`)
      .then((r) => (r.ok ? (r.json() as Promise<{ highlights?: Highlight[] }>) : null))
      .then((j) =>
        (j?.highlights ?? [])
          .filter((h) => typeof h.image === 'string' && h.title?.en && h.body?.en)
          .map((h) => ({ ...h, image: `${DOWNLOAD}/${tag}/${h.image}` })),
      )
      .catch(() => [] as Highlight[]),
    fetch(`${API}/${tag}`, { headers: { Accept: 'application/vnd.github+json' } })
      .then((r) => (r.ok ? (r.json() as Promise<{ body?: string }>) : null))
      .then((j) => parseReleaseNotes(j?.body))
      .catch(() => undefined),
  ]);
  if (!highlights.length && !notes) return null;
  return { version, highlights, notes };
}

const SEEN_KEY = 'whatsNewSeen';

/**
 * The version whose news is still to be shown after an update: this one, once.
 * A fresh install has nothing to catch up on, so the first run only notes the
 * version it is on.
 */
export async function versionToAnnounce(): Promise<string | null> {
  const now = currentVersion();
  const seen = await getItem(SEEN_KEY);
  if (seen === now) return null;
  if (seen == null) {
    await setItem(SEEN_KEY, now);
    return null;
  }
  return now;
}

export async function markAnnounced(version: string): Promise<void> {
  await setItem(SEEN_KEY, version);
}
