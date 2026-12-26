/** A station's drawing as a file, for what is not the app: the notification, the
 *  lock screen, the widget and the car. Made the first time it is asked for. */
import { Directory, File, Paths } from 'expo-file-system';

import { flatPng } from './flatPng';
import { stationLook, stationOf, stationShapes } from './stationLook';

const SIDE = 384;
const made = new Map<string, string | undefined>();

export function stationArtUrl(song: Parameters<typeof stationOf>[0]): string | undefined {
  const id = stationOf(song);
  if (!id) return undefined;
  if (!made.has(id)) made.set(id, write(id));
  return made.get(id);
}

function write(id: string): string | undefined {
  try {
    const { body, needle, spot } = stationLook(id);
    const dir = new Directory(Paths.document, 'station-art');
    if (!dir.exists) dir.create({ intermediates: true });
    // Named by what it looks like, so a new palette is a new file.
    const file = new File(dir, `${body}-${needle}-${Math.round(spot * 100)}.png`.replace(/#/g, ''));
    if (!file.exists) file.write(flatPng(body, stationShapes(id), SIDE));
    return file.uri;
  } catch {
    // No picture, as before.
    return undefined;
  }
}
