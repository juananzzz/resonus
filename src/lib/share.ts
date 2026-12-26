/**
 * Sharing a song, album or playlist with someone else: the server mints a
 * public link (`createShare`) and the system share sheet takes it from there.
 *
 * Subsonic only — Jellyfin has no equivalent — and only when the server allows
 * it, which is what `useCanShare` checks before showing any button.
 */
import { Share } from 'react-native';

import { createTranscodedShare, setShareDownloadable } from '@/api/navidrome';
import { createShare, getShareUrl } from '@/api/subsonic';
import { useAuthStore } from '@/store/auth';

/**
 * Can this profile decide whether a link allows downloading? Only Navidrome
 * can, and only through its own API, so only a Navidrome profile that kept the
 * password for it (they all do since playlist covers; older ones may not).
 */
export function canShareDownloads(): boolean {
  const auth = useAuthStore.getState().auth;
  return auth?.serverType === 'navidrome' && !!(auth.ndPassword || auth.password);
}

export interface ShareResult {
  /** The link exists and was handed to the system. */
  ok: boolean;
  /** The link was made, but downloads could not be turned on for it. */
  downloadsFailed?: boolean;
}

/** What the songs behind a link are converted to; null = the original files. */
export interface ShareQuality {
  format: string;
  maxBitRate: number;
}

/**
 * Creates the link and opens the share sheet. `ok` is false if the server
 * refused to create it (sharing turned off, no permission, no connection), so
 * the caller can say so; the sheet being dismissed is not a failure.
 *
 * `expiresAt` is when the link should stop working (ms since 1970); without it
 * the server's own default decides, as it always did. `downloadable` only means
 * anything where `canShareDownloads` is true, and failing at it doesn't sink
 * the share: a link that plays is still a link.
 */
export async function shareItem(
  id: string,
  description?: string,
  expiresAt?: number,
  downloadable?: boolean,
  quality?: ShareQuality | null,
): Promise<ShareResult> {
  const auth = useAuthStore.getState().auth;
  if (!auth) return { ok: false };
  // A converted link is made in one go, downloads included, through
  // Navidrome's own API: there is nothing to set afterwards.
  if (quality && canShareDownloads()) {
    let url: string;
    try {
      const shareId = await createTranscodedShare(auth, {
        id,
        description,
        expiresAt,
        downloadable: !!downloadable,
        ...quality,
      });
      url = await getShareUrl(auth, shareId);
    } catch {
      return { ok: false };
    }
    await openShareSheet(url);
    return { ok: true };
  }
  let share: { id: string; url: string };
  try {
    share = await createShare(auth, id, description, expiresAt);
  } catch {
    return { ok: false };
  }
  let downloadsFailed = false;
  if (downloadable && canShareDownloads()) {
    try {
      await setShareDownloadable(auth, share.id, true, description);
    } catch {
      downloadsFailed = true;
    }
  }
  await openShareSheet(share.url);
  return { ok: true, downloadsFailed };
}

async function openShareSheet(url: string): Promise<void> {
  try {
    // As `message` and not `url`: Android's share sheet ignores `url`, and the
    // apps people send links to (messengers, notes) all read the message.
    await Share.share({ message: url });
  } catch {
    // The sheet failed to open or was closed: the link exists either way.
  }
}
