/** A saved queue's picture: the song it stopped at, big, and the covers that
 *  come after it in a strip, fading out. */
import { View } from 'react-native';

import { COVER, songCoverUrl, type Song } from '@/api/data';
import Icon from '@/components/Icon';
import { stationOf } from '@/lib/stationLook';
import { heardAt, type SavedQueueEntry } from '@/lib/savedQueues';
import { Cover, useCoverRadius } from './Cover';

/** The same in both themes, as the covers are. */
const FRAME = '#141518';
const FADE = [1, 0.85, 0.6, 0.45];

/** The covers after the one it stopped at, each once, starting over at the top
 *  when the end is near. */
function upNext(entry: SavedQueueEntry, stopped: Song | undefined): Song[] {
  const seen = new Set([stopped?.albumId]);
  const next: Song[] = [];
  for (const s of [...entry.queue.slice(entry.index + 1), ...entry.queue.slice(0, entry.index)]) {
    if (seen.has(s.albumId)) continue;
    seen.add(s.albumId);
    next.push(s);
    if (next.length === FADE.length) break;
  }
  return next;
}

/** A cover filling a box that is not square. */
function Crop({ song, w, h, opacity }: { song?: Song; w: number; h: number; opacity?: number }) {
  return (
    <View style={{ width: w, height: h, overflow: 'hidden', alignItems: 'center', justifyContent: 'center', opacity }}>
      <Cover
        uri={song ? songCoverUrl(song, w > 100 ? COVER.card : COVER.thumb) : undefined}
        size={Math.max(w, h)}
        station={stationOf(song)}
        style={{ borderRadius: 0, borderWidth: 0 }}
      />
    </View>
  );
}

export function SavedQueueArt({ entry, size }: { entry: SavedQueueEntry; size: number }) {
  const corner = useCoverRadius(size);
  const stopped = heardAt(entry) ?? undefined;
  const next = upNext(entry, stopped);
  const gap = Math.max(1, size * 0.02);
  // One album from start to end has nothing for a strip.
  const strip = next.length > 0 ? size * 0.25 : 0;
  // On a drawn radio the arrow sits in its left speaker, not across it.
  const drawn = !strip && !!stationOf(stopped) && !songCoverUrl(stopped!, COVER.card);
  const tile = (size - gap * (next.length - 1)) / Math.max(1, next.length);
  return (
    <View
      style={{
        width: size,
        height: size,
        gap,
        flexDirection: 'row',
        borderRadius: corner,
        overflow: 'hidden',
        backgroundColor: FRAME,
      }}
    >
      <View>
        <Crop song={stopped} w={strip ? size - strip - gap : size} h={size} />
        <View
          style={
            drawn
              ? { position: 'absolute', left: size * 0.18, top: size * 0.695 }
              : { position: 'absolute', left: size * 0.05, bottom: size * 0.04 }
          }
        >
          <Icon name="play" size={size * (drawn ? 0.13 : 0.2)} color="#fff" />
        </View>
      </View>
      {strip ? (
        <View style={{ gap }}>
          {next.map((s, i) => (
            <Crop key={s.id} song={s} w={strip} h={tile} opacity={FADE[i]} />
          ))}
        </View>
      ) : null}
    </View>
  );
}
