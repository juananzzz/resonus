/**
 * What a release brings, as the app shows it: a few highlights, each a
 * screenshot, a title and a sentence or two, and under them every line of the
 * changelog.
 *
 * The highlights are written per release in `release-notes/<version>/`
 * (`highlights.json` and its screenshots), and the app reads them from the
 * repository at that version's tag; the release itself carries only the app. A
 * release without them still has its changelog lines: the screen then shows
 * those alone, and the update prompt falls back on its dialog.
 *
 * In English only, like the changelog: news written per release would never
 * be translated into every language in time.
 */
import { withDeadline } from '@/api/deadline';
import { currentVersion, GITHUB_MS } from '@/lib/appUpdate';
import { parseReleaseNotes, type ReleaseNotes } from '@/lib/releaseNotes';
import { getItem, setItem } from '@/lib/storage';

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
const RAW = `https://raw.githubusercontent.com/${REPO}`;
const API = `https://api.github.com/repos/${REPO}/releases/tags`;

/** A JSON file, or null when it is not there. */
function read<T>(url: string, headers?: Record<string, string>): Promise<T | null> {
  return withDeadline(GITHUB_MS, async (signal) => {
    const res = await fetch(url, { headers, signal });
    if (res.status === 404) return null;
    if (!res.ok) throw new Error(`GitHub answered ${res.status}`);
    return (await res.json()) as T;
  });
}

/**
 * The highlights and notes of one release, or null when it has neither. Throws
 * when there is nothing to show because GitHub did not answer: that is not to
 * be remembered as a release without news.
 */
export async function fetchWhatsNew(version: string): Promise<WhatsNew | null> {
  const tag = `v${version}`;
  let failed: unknown = null;
  const [highlights, notes] = await Promise.all([
    read<{ highlights?: Highlight[] }>(`${RAW}/${tag}/release-notes/${version}/highlights.json`)
      .then((j) =>
        (j?.highlights ?? [])
          .filter((h) => typeof h.image === 'string' && typeof h.title === 'string' && typeof h.body === 'string')
          .map((h) => ({ ...h, image: `${RAW}/${tag}/release-notes/${version}/${h.image}` })),
      )
      .catch((e: unknown) => {
        failed = e;
        return [] as Highlight[];
      }),
    read<{ body?: string }>(`${API}/${tag}`, { Accept: 'application/vnd.github+json' })
      .then((j) => parseReleaseNotes(j?.body))
      .catch((e: unknown) => {
        failed = e;
        return undefined;
      }),
  ]);
  if (!highlights.length && !notes) {
    if (failed) throw failed;
    return null;
  }
  return { version, highlights, notes, pageUrl: `https://github.com/${REPO}/releases/tag/${tag}` };
}

const LAST_RUN_KEY = 'lastRunVersion';

/**
 * The version this one replaced, on the first run after an update; null on
 * any other run, and on a fresh install (nothing was updated). Each call
 * notes the version running, so it answers once.
 */
export async function updatedFrom(): Promise<string | null> {
  const now = currentVersion();
  const last = await getItem(LAST_RUN_KEY);
  if (last === now) return null;
  await setItem(LAST_RUN_KEY, now);
  return last;
}
