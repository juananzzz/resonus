/**
 * Folders for playlists, kept on the phone: no server has them. A playlist is
 * in one folder at most, and a folder holds playlists only.
 */
export interface PlaylistFolder {
  id: string;
  name: string;
  created: number;
  /** Ids. One the server no longer has stays until it is deleted from here:
   *  a list that did not load is not a playlist that is gone. */
  playlists: string[];
}

export function folderOf(folders: PlaylistFolder[], playlistId: string): PlaylistFolder | undefined {
  return folders.find((f) => f.playlists.includes(playlistId));
}

/** Every id that is inside some folder. */
export function filed(folders: PlaylistFolder[]): Set<string> {
  return new Set(folders.flatMap((f) => f.playlists));
}

/** Moves a playlist into a folder, or out of any with null. */
export function moveTo(
  folders: PlaylistFolder[],
  playlistId: string,
  folderId: string | null,
): PlaylistFolder[] {
  return folders.map((f) => {
    const has = f.playlists.includes(playlistId);
    if (f.id === folderId) return has ? f : { ...f, playlists: [...f.playlists, playlistId] };
    return has ? { ...f, playlists: f.playlists.filter((id) => id !== playlistId) } : f;
  });
}

/** Rewrites the ids after the server renamed its own. */
export function remapFolders(folders: PlaylistFolder[], f: (id: string) => string): PlaylistFolder[] {
  return folders.map((x) => ({ ...x, playlists: [...new Set(x.playlists.map(f))] }));
}

/** What was stored, without anything that is not a folder. */
export function parseFolders(raw: string | null): PlaylistFolder[] {
  if (!raw) return [];
  const data: unknown = JSON.parse(raw);
  if (!Array.isArray(data)) return [];
  return data.filter(
    (f): f is PlaylistFolder =>
      !!f && typeof f.id === 'string' && typeof f.name === 'string' && Array.isArray(f.playlists),
  );
}

export function folderHref(id: string): `/playlist-folder/${string}` {
  return `/playlist-folder/${id}`;
}

/** When something in it was last played, or all of it at once. */
export function folderPlayed(folder: PlaylistFolder, times: Record<string, number>): number {
  return Math.max(
    times[folderHref(folder.id)] ?? 0,
    ...folder.playlists.map((id) => times[`/playlist/${id}`] ?? 0),
  );
}
