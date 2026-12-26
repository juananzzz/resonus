import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import type { Song } from '@/api/subsonic';
import { concat, taggerFor } from '@/lib/exportTags';
import { parseID3 } from '@/lib/id3';

const song = {
  id: '1',
  title: 'Canción',
  artist: 'Fir & Stone',
  album: 'Kites',
  albumArtists: [{ id: 'a', name: 'Fir' }],
  track: 3,
  year: 2021,
  comment: 'nota',
} as Song;
const cover = Uint8Array.from({ length: 90_000 }, (_, i) => (i < 2 ? [0xff, 0xd8][i] : (i * 7) % 256));
const ascii = (s: string) => Uint8Array.from(s, (c) => c.charCodeAt(0));

function run(ext: string, file: Uint8Array, block: number): Uint8Array {
  const tagger = taggerFor(ext, song, cover)!;
  const out: Uint8Array[] = [];
  for (let i = 0; i < file.length; i += block) out.push(tagger.push(file.slice(i, i + block)));
  return concat([...out, tagger.finish()]);
}

describe('tags put back on export', () => {
  it('gives an AAC file, which has none, all of them', () => {
    const audio = Uint8Array.from({ length: 5000 }, (_, i) => (i === 0 ? 0xff : i % 200));
    const out = run('aac', audio, 2048);
    const tags = parseID3(out);
    assert.equal(tags.title, 'Canción');
    assert.equal(tags.artist, 'Fir & Stone');
    assert.equal(tags.albumArtist, 'Fir');
    assert.equal(tags.track, 3);
    assert.equal(tags.year, 2021);
    assert.equal(tags.comment, 'nota');
    assert.equal(tags.coverMime, 'image/jpeg');
    assert.equal(Buffer.from(tags.coverBase64!, 'base64').length, cover.length);
    assert.deepEqual(out.subarray(out.length - audio.length), audio);
  });

  it('keeps what an MP3 says and only adds the cover', () => {
    const title = Uint8Array.from([...ascii('TIT2'), 0, 0, 0, 6, 0, 0, 3, ...ascii('Other')]);
    const file = Uint8Array.from([...ascii('ID3'), 4, 0, 0, 0, 0, 0, title.length + 10, ...title, ...new Uint8Array(10), 0xff, 0xfb, 1, 2]);
    const out = run('mp3', file, 4096);
    assert.equal(parseID3(out).title, 'Other');
    assert.ok(parseID3(out).coverBase64);
    assert.deepEqual([...out.subarray(-4)], [0xff, 0xfb, 1, 2]);
  });

  it('lets through what it does not recognise', () => {
    const file = Uint8Array.from({ length: 900 }, (_, i) => i % 256);
    assert.deepEqual(run('opus', file, 100), file);
    assert.equal(taggerFor('flac', song, cover), null);
  });
});
