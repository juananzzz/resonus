import type { Song } from '@/api/data';
import { art } from './artPalette';
import { hashText } from './hashText';

const BODIES = [art.mustard, art.mint, art.brick, art.sky, art.lilac, art.rose, art.sage] as const;
/** On these the red needle would be lost beside the body. */
const WARM: readonly string[] = [art.brick, art.rose];

/** What a station's drawing looks like: the same for the same station, always. */
export function stationLook(id: string): { body: string; needle: string; spot: number } {
  const h = hashText(id);
  const body = BODIES[h % BODIES.length];
  return {
    body,
    needle: WARM.includes(body) ? art.blue : art.brick,
    // Where the needle stands on the dial, 0 to 1.
    spot: ((h >>> 8) % 101) / 100,
  };
}

/** The station a song is, for `Cover` to draw it. A podcast episode has an address too, and is not one. */
export function stationOf(song: Pick<Song, 'id' | 'url' | 'vod' | 'podcastChannelId'> | null | undefined): string | undefined {
  return song?.url && !song.vod && !song.podcastChannelId ? song.id : undefined;
}
