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
 *
 * In English only, like the changelog: news written per release would never
 * be translated into every language in time.
 */
import { parseReleaseNotes, type ReleaseNotes } from '@/lib/releaseNotes';

export interface Highlight {
  /** A URL, or a bundled image (the in-app test). */
  image: string | number;
  title: string;
  body: string;
}

export interface WhatsNew {
  version: string;
  highlights: Highlight[];
  notes?: ReleaseNotes;
  /** The release on GitHub. */
  pageUrl: string;
}

const REPO = 'juananzzz/resonus';
const DOWNLOAD = `https://github.com/${REPO}/releases/download`;
const API = `https://api.github.com/repos/${REPO}/releases/tags`;

/** The highlights and notes of one release, or null when it has neither. */
export async function fetchWhatsNew(version: string): Promise<WhatsNew | null> {
  const tag = `v${version}`;
  const [highlights, notes] = await Promise.all([
    fetch(`${DOWNLOAD}/${tag}/highlights.json`)
      .then((r) => (r.ok ? (r.json() as Promise<{ highlights?: Highlight[] }>) : null))
      .then((j) =>
        (j?.highlights ?? [])
          .filter((h) => typeof h.image === 'string' && typeof h.title === 'string' && typeof h.body === 'string')
          .map((h) => ({ ...h, image: `${DOWNLOAD}/${tag}/${h.image}` })),
      )
      .catch(() => [] as Highlight[]),
    fetch(`${API}/${tag}`, { headers: { Accept: 'application/vnd.github+json' } })
      .then((r) => (r.ok ? (r.json() as Promise<{ body?: string }>) : null))
      .then((j) => parseReleaseNotes(j?.body))
      .catch(() => undefined),
  ]);
  if (!highlights.length && !notes) return null;
  return { version, highlights, notes, pageUrl: `https://github.com/${REPO}/releases/tag/${tag}` };
}
