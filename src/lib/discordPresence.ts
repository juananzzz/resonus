/**
 * What is playing, on the user's Discord profile (native module
 * `DiscordPresence`, Android only). It talks to the Discord app on the phone,
 * so nothing here holds an account or a token; off by default.
 *
 * The cover never goes out as a server address with credentials in it: the
 * server's public link when it has one and Discord can reach it, otherwise the
 * Cover Art Archive when the album is tagged with MusicBrainz, otherwise the
 * album's artwork in the iTunes catalogue, otherwise none (Discord shows the
 * app's icon).
 */
import { requireOptionalNativeModule } from 'expo-modules-core';
import { Platform } from 'react-native';

import { getPublicAlbumArt } from '@/api/backend';
import { withDeadline } from '@/api/deadline';
import { isManualOffline } from '@/api/netGate';
import type { Song } from '@/api/subsonic';
import { tg } from '@/i18n';
import { isLanUrl } from '@/lib/serverUrls';
import { useAuthStore } from '@/store/auth';
import { currentSong, usePlayerStore } from '@/store/player';
import { isIncognito } from '@/store/incognito';
import { useSettings } from '@/store/settings';

/**
 * The Resonus application in Discord's developer portal: the name and icon the
 * song is shown under. Public by nature — it ships inside the app, and the
 * application's secret and bot token are a different thing that never comes
 * near this file.
 *
 * It was left empty when the feature landed and never filled in, so everything
 * here stood down and "Show on Discord" was a switch answered by silence, with
 * nothing to reproduce and nothing to report (#369).
 */
const DISCORD_APP_ID = '1578759549442199724';

/**
 * How far the last attempt got, for the line in Settings. `idle` is nothing in
 * flight; the rest are the reasons a switch that is on can still be showing
 * nothing, which is the part that was impossible to see from outside.
 */
export type DiscordStatus = 'idle' | 'noDiscord' | 'connecting' | 'connected' | 'noAnswer';

let status: DiscordStatus = 'idle';
const watchers = new Set<(s: DiscordStatus) => void>();

function setStatus(next: DiscordStatus) {
  if (status === next) return;
  status = next;
  for (const watcher of watchers) watcher(next);
}

export function discordStatus(): DiscordStatus {
  return status;
}

/** Follows the status until the returned function is called. */
export function watchDiscordStatus(fn: (s: DiscordStatus) => void): () => void {
  watchers.add(fn);
  return () => {
    watchers.delete(fn);
  };
}

/** A position this far off what was sent is a seek, worth sending again. */
const SEEK_SLACK_MS = 3000;

const native =
  Platform.OS === 'android'
    ? requireOptionalNativeModule<{
        isInstalled: () => boolean;
        setActivity: (appId: string, activity: Record<string, unknown>) => void;
        clear: () => void;
        addListener: (event: string, fn: (payload: { status: string }) => void) => { remove: () => void };
      }>('DiscordPresence')
    : null;

// What the native side got to, as it gets there. Attached once: the module is
// a singleton and the listener outlives any one run of `startDiscordPresence`.
native?.addListener('onStatus', ({ status: value }) => {
  setStatus(value as DiscordStatus);
});

/** Whether this build has the switch: Android, with the native module. */
export function discordPresenceSupported(): boolean {
  return !!native;
}

export function discordInstalled(): boolean {
  try {
    return !!native?.isInstalled();
  } catch {
    return false;
  }
}

/** Reachable from Discord's side: not a home network, not a tailnet. */
function isPublicUrl(url: string): boolean {
  if (isLanUrl(url)) return false;
  const host = /^https?:\/\/([^/:?#]+)/i.exec(url)?.[1]?.toLowerCase();
  if (!host || !host.includes('.')) return false;
  if (host.endsWith('.ts.net')) return false;
  return !/^100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7])\./.test(host);
}

/** The server's link, moved onto an address of the same server Discord can reach. */
function publicServerArt(found: string): string | undefined {
  if (isPublicUrl(found)) return found;
  const a = useAuthStore.getState().auth;
  const base = (a?.urls ?? (a ? [a.serverUrl] : [])).find(isPublicUrl);
  if (!base) return undefined;
  const origin = /^https?:\/\/[^/]+/i.exec(base)?.[0];
  return origin ? found.replace(/^https?:\/\/[^/]+/i, origin) : undefined;
}

/** Lowercase, no "(Deluxe Edition)", "[Remastered]" or " - EP", letters and digits only. */
function plain(s: string): string {
  return s
    .toLowerCase()
    .replace(/\s+-\s+(single|ep)$/, '')
    .replace(/[([{][^)\]}]*[)\]}]/g, ' ')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();
}

/** The song waits for its cover to go up, so nobody is waited for longer. */
const ART_MS = 8000;

/** The front cover from MusicBrainz's archive, as the address it finally lands on. */
async function coverArchiveArt(releaseId: string): Promise<string | undefined> {
  return withDeadline(ART_MS, async (signal) => {
    const res = await fetch(
      `https://coverartarchive.org/release/${encodeURIComponent(releaseId)}/front-250`,
      { method: 'HEAD', signal },
    );
    return res.ok ? res.url : undefined;
  });
}

/**
 * The album in the iTunes catalogue, only when it is the same artist and the
 * same album: the first hit alone is often someone else's record.
 */
async function itunesArt(song: Song): Promise<string | undefined> {
  const artist = plain(song.albumArtists?.[0]?.name ?? song.artist ?? '');
  const album = plain(song.album ?? '');
  if (!artist || !album) return undefined;
  const json = await withDeadline(ART_MS, async (signal) => {
    const res = await fetch(
      `https://itunes.apple.com/search?entity=album&limit=10&term=${encodeURIComponent(`${artist} ${album}`)}`,
      { signal },
    );
    // Too many questions in a minute is answered 403: asked again another time.
    if (!res.ok) throw new Error(`itunes ${res.status}`);
    return (await res.json()) as {
      results?: { artistName?: string; collectionName?: string; artworkUrl100?: string }[];
    };
  });
  const hit = json.results?.find((r) => {
    const a = plain(r.artistName ?? '');
    const c = plain(r.collectionName ?? '');
    return !!a && (a === artist || a.includes(artist) || artist.includes(a)) && c === album;
  });
  return hit?.artworkUrl100?.replace('100x100bb', '300x300bb');
}

const artCache = new Map<string, string | null>();

/** Discord's limit for an image URL; a longer one is dropped, so the next source gets a go. */
const MAX_IMAGE_URL = 300;

function fits(url: string | undefined): string | undefined {
  return url && url.length <= MAX_IMAGE_URL ? url : undefined;
}

async function coverFor(song: Song): Promise<string | undefined> {
  // A podcast's picture is the publisher's own, public already.
  if (song.coverArt && /^https:\/\//i.test(song.coverArt)) return fits(song.coverArt);
  const a = useAuthStore.getState().auth;
  // With the server: some number their albums, and two have a number 12.
  const key = song.albumId
    ? `${a?.serverUrl ?? ''}|${song.albumId}`
    : `${song.artist ?? ''}|${song.album ?? ''}`;
  const cached = artCache.get(key);
  if (cached !== undefined) return cached ?? undefined;
  if (isManualOffline()) return undefined;
  let url: string | undefined;
  // One that did not answer may the next time: only a real no is remembered.
  let failed = false;
  const missed = () => {
    failed = true;
    return undefined;
  };
  if (a && song.albumId && !song.podcastChannelId) {
    const found = await getPublicAlbumArt(a, song.albumId).catch(missed);
    url = fits(found?.url ? publicServerArt(found.url) : undefined);
    if (!url && found?.musicBrainzId) {
      url = fits(await coverArchiveArt(found.musicBrainzId).catch(missed));
    }
  }
  if (!url && !song.podcastChannelId) url = fits(await itunesArt(song).catch(missed));
  if (url || !failed) artCache.set(key, url ?? null);
  return url;
}

/**
 * Follows the player until the returned function is called. Sends on a new
 * song, on play and pause, and on a seek; the position ticking on is not news.
 */
export function startDiscordPresence(): () => void {
  if (!discordPresenceSupported()) return () => {};
  let sentKey: string | null = null;
  let sentStart = 0;
  let seq = 0;
  // The song on the profile, and the one waiting out the delay to replace it.
  let shownId: string | null = null;
  let waiting: { id: string; since: number } | null = null;
  let timer: ReturnType<typeof setTimeout> | null = null;

  const takeDown = () => {
    if (sentKey !== null) {
      sentKey = null;
      shownId = null;
      seq++;
      native?.clear();
    }
  };

  const update = () => {
    const st = usePlayerStore.getState();
    const song = currentSong(st);
    const {
      discordShowPaused,
      discordStatusDisplay,
      discordCardTitle,
      discordShowPodcasts,
      discordDelaySec,
      discordShowCover,
    } = useSettings.getState();
    const paused = !st.isPlaying;
    // A podcast episode, or a radio station: a stream with no end.
    const notMusic = !!song && (!!song.podcastChannelId || (!!song.url && !song.vod));
    if (!song || (paused && !discordShowPaused) || isIncognito() || (notMusic && !discordShowPodcasts)) {
      takeDown();
      return;
    }
    // A new song waits a few seconds before it is news, so skipping through
    // a list does not send one update per skip. The one on the profile stays
    // until then. A pause, a seek or the same song again go at once.
    if (discordDelaySec > 0 && song.id !== shownId) {
      const now = Date.now();
      if (waiting?.id !== song.id) waiting = { id: song.id, since: now };
      const left = waiting.since + discordDelaySec * 1000 - now;
      if (left > 0) {
        if (timer) clearTimeout(timer);
        timer = setTimeout(() => {
          timer = null;
          update();
        }, left);
        return;
      }
    }
    waiting = null;
    const speed = st.speed || 1;
    const start = Date.now() - (st.positionSec * 1000) / speed;
    // Playing, a song is news when it changes or jumps. Paused it stands still,
    // so only a change of song or of state is: `start` is worked out from the
    // clock, which keeps moving while the position does not, and comparing it
    // would send the same paused song again every few seconds.
    const key = `${song.id}|${paused ? 'paused' : 'playing'}`;
    if (sentKey === key && (paused || Math.abs(start - sentStart) < SEEK_SLACK_MS)) return;
    sentKey = key;
    sentStart = start;
    shownId = song.id;
    const mine = ++seq;
    const durationSec = st.durationSec || song.duration || 0;
    // Live radio has no end, and a sped-up track ends sooner than it says.
    const timed = durationSec > 0 && !(song.url && !song.vod);
    // Paused, there is no clock to show, but sending none does not stop one:
    // Discord then counts on its own from when the status arrived, from zero
    // and on and on (#395). A clock that ends where the song stopped holds
    // still instead, since Discord never counts past the end.
    const stamps = !timed
      ? {}
      : paused
        ? { start: Math.round(start), end: Math.round(Math.max(start + 1000, Date.now())) }
        : { start: Math.round(start), end: Math.round(start + (durationSec * 1000) / speed) };
    // A clock standing still reads like one stuck, so a paused song says so,
    // on the line under the title.
    const artist = paused ? [song.artist, tg('Paused')].filter(Boolean).join(' · ') : song.artist;
    const cover = discordShowCover ? coverFor(song) : Promise.resolve(undefined);
    void cover.then((image) => {
      if (mine !== seq) return;
      native?.setActivity(DISCORD_APP_ID, {
        // What comes after "Listening to" on top of the profile card.
        name:
          discordCardTitle === 'song'
            ? song.title
            : discordCardTitle === 'artist'
              ? song.artist || song.title
              : 'Resonus',
        title: song.title,
        artist,
        album: song.album,
        image,
        display: discordStatusDisplay,
        ...stamps,
      });
    });
  };

  update();
  const unsubscribe = usePlayerStore.subscribe(update);
  // Turning incognito on takes the song down there and then, and off puts it up.
  const unsubscribeIncognito = useSettings.subscribe((s, prev) => {
    if (s.incognito !== prev.incognito) update();
  });
  return () => {
    unsubscribe();
    unsubscribeIncognito();
    if (timer) clearTimeout(timer);
    seq++;
    if (sentKey !== null) native?.clear();
  };
}
