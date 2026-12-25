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

/** One flat piece of the drawing, in hundredths of its side. */
export interface Shape {
  x: number;
  y: number;
  w: number;
  h: number;
  color: string;
  round: number;
}

const TICKS = Array.from({ length: 13 }, (_, i) => i);

/** The drawing over its `body`, back to front: for the screen and for the file the system shows. */
export function stationShapes(id: string, small = false): Shape[] {
  const { needle, spot } = stationLook(id);
  const at = (x: number, y: number, w: number, h: number, color: string, round = 0) => ({ x, y, w, h, color, round });
  // A row's thumbnail has no pixels for thirteen marks.
  const ticks = small ? TICKS.filter((i) => i % 2 === 0) : TICKS;
  return [
    at(10, 20, 80, 35, art.cream, 4),
    ...ticks.map((i) => {
      const tall = i % 4 === 0;
      return at(15.5 + i * 5.7, tall ? 25 : 29, small ? 1.8 : 1.1, tall ? 19 : 11, art.ink);
    }),
    at(16 + spot * 66, 21, 2.6, 33, needle),
    at(14, 66, 20, 20, art.ink, 10),
    at(66, 66, 20, 20, art.ink, 10),
    ...[68.5, 74.5, 80.5].map((y) => at(40, y, 20, 2.4, art.ink, 1.2)),
  ];
}

/** The station a song is, for `Cover` to draw it. A podcast episode has an address too, and is not one. */
export function stationOf(song: Pick<Song, 'id' | 'url' | 'vod' | 'podcastChannelId'> | null | undefined): string | undefined {
  return song?.url && !song.vod && !song.podcastChannelId ? song.id : undefined;
}
