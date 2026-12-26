/**
 * Puts back what the server's conversion leaves out of a file: Navidrome drops
 * the cover from everything it converts, and AAC comes with no tags at all.
 * Only what is missing is added; what the file already says is kept.
 *
 * The file goes through in blocks (`push`, then `finish`), so a long one is
 * never held whole in memory. Whatever cannot be read goes through untouched.
 */
import type { Song } from '@/api/subsonic';

import { uint8ToBase64 } from './id3';

export interface Tagger {
  push: (chunk: Uint8Array) => Uint8Array;
  finish: () => Uint8Array;
}

const EMPTY = new Uint8Array(0);

export function concat(parts: Uint8Array[]): Uint8Array {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let at = 0;
  for (const p of parts) {
    out.set(p, at);
    at += p.length;
  }
  return out;
}

function ascii(text: string): Uint8Array {
  const out = new Uint8Array(text.length);
  for (let i = 0; i < text.length; i++) out[i] = text.charCodeAt(i) & 0xff;
  return out;
}

function imageMime(image: Uint8Array): string {
  if (image[0] === 0x89 && image[1] === 0x50) return 'image/png';
  if (image[0] === 0x52 && image[1] === 0x49) return 'image/webp';
  return 'image/jpeg';
}

function gain(db: number | undefined): string | undefined {
  return db === undefined ? undefined : `${db.toFixed(2)} dB`;
}

/** The song's fields under both formats' names: ID3 frame, Vorbis key, value. */
function fields(song: Song): [string, string, string][] {
  const advisory = { explicit: '1', clean: '2' }[song.explicitStatus ?? ''];
  const rg = song.replayGain;
  const all: [string, string, string | number | undefined][] = [
    ['TIT2', 'TITLE', song.title],
    ['TPE1', 'ARTIST', song.artist],
    ['TPE2', 'ALBUMARTIST', song.albumArtists?.map((a) => a.name).join(', ')],
    ['TALB', 'ALBUM', song.album],
    ['TRCK', 'TRACKNUMBER', song.track],
    ['TPOS', 'DISCNUMBER', song.discNumber],
    ['TDRC', 'DATE', song.year],
    ['TCON', 'GENRE', song.genres?.map((g) => g.name).join('; ') || song.genre],
    ['TBPM', 'BPM', song.bpm],
    ['TSRC', 'ISRC', song.isrc?.[0]],
    ['COMM', 'COMMENT', song.comment],
    ['TXXX', 'ITUNESADVISORY', advisory],
    ['TXXX', 'REPLAYGAIN_TRACK_GAIN', gain(rg?.trackGain)],
    ['TXXX', 'REPLAYGAIN_TRACK_PEAK', rg?.trackPeak],
    ['TXXX', 'REPLAYGAIN_ALBUM_GAIN', gain(rg?.albumGain)],
    ['TXXX', 'REPLAYGAIN_ALBUM_PEAK', rg?.albumPeak],
  ];
  return all.flatMap(([id, key, v]) => (v ? [[id, key, String(v)]] : []));
}

// ── ID3 (MP3 and AAC) ────────────────────────────────────────────────────────

function sizeBytes(n: number, bits: 7 | 8): number[] {
  const mask = bits === 7 ? 0x7f : 0xff;
  return [3, 2, 1, 0].map((i) => (n >>> (i * bits)) & mask);
}

/** UTF-16 with its mark: the one encoding both 2.3 and 2.4 read. */
function utf16(text: string): number[] {
  const out = [0xff, 0xfe];
  for (let i = 0; i < text.length; i++) {
    const c = text.charCodeAt(i);
    out.push(c & 0xff, c >>> 8);
  }
  return out;
}

function id3Frame(id: string, body: Uint8Array, version: number): Uint8Array {
  return concat([ascii(id), Uint8Array.from([...sizeBytes(body.length, version >= 4 ? 7 : 8), 0, 0]), body]);
}

function id3Text(id: string, key: string, value: string, version: number): Uint8Array {
  if (id === 'TDRC' && version < 4) id = 'TYER';
  const lead =
    id === 'TXXX' ? [...utf16(key), 0, 0] : id === 'COMM' ? [...ascii('eng'), ...utf16(''), 0, 0] : [];
  return id3Frame(id, Uint8Array.from([1, ...lead, ...utf16(value)]), version);
}

/** The tag to put in front, and how much of the file it takes the place of. */
function id3Tag(head: Uint8Array, song: Song, cover?: Uint8Array): { tag: Uint8Array; skip: number } | null {
  let version = 4;
  let skip = 0;
  let kept: Uint8Array = EMPTY;
  const have = new Set<string>();
  if (head[0] === 0x49 && head[1] === 0x44 && head[2] === 0x33) {
    version = head[3];
    // Flags change how the frames are read: left as it is.
    if ((version !== 3 && version !== 4) || head[5] !== 0) return null;
    const read = (at: number, bits: number) =>
      [0, 1, 2, 3].reduce((n, i) => n * 2 ** bits + head[at + i], 0);
    skip = 10 + read(6, 7);
    if (skip > head.length) return null;
    let at = 10;
    while (at + 10 <= skip && head[at] !== 0) {
      const size = read(at + 4, version === 4 ? 7 : 8);
      if (at + 10 + size > skip) return null;
      have.add(String.fromCharCode(...head.subarray(at, at + 4)));
      at += 10 + size;
    }
    kept = head.subarray(10, at);
  }
  if (have.has('TYER')) have.add('TDRC');
  const frames = fields(song)
    .filter(([id]) => !have.has(id))
    .map(([id, key, value]) => id3Text(id, key, value, version));
  if (cover && !have.has('APIC')) {
    const lead = [0, ...ascii(imageMime(cover)), 0, 3, 0];
    frames.push(id3Frame('APIC', concat([Uint8Array.from(lead), cover]), version));
  }
  const body = concat([kept, ...frames]);
  const header = Uint8Array.from([...ascii('ID3'), version, 0, 0, ...sizeBytes(body.length, 7)]);
  return { tag: concat([header, body]), skip };
}

function id3Tagger(song: Song, cover?: Uint8Array): Tagger {
  let started = false;
  return {
    push: (chunk) => {
      if (started) return chunk;
      started = true;
      const made = id3Tag(chunk, song, cover);
      return made ? concat([made.tag, chunk.subarray(made.skip)]) : chunk;
    },
    finish: () => EMPTY,
  };
}

// ── Ogg Opus ─────────────────────────────────────────────────────────────────

const CRC = Uint32Array.from({ length: 256 }, (_, i) => {
  let r = i << 24;
  for (let k = 0; k < 8; k++) r = r & 0x80000000 ? (r << 1) ^ 0x04c11db7 : r << 1;
  return r >>> 0;
});

function le32(n: number): number[] {
  return [n & 0xff, (n >>> 8) & 0xff, (n >>> 16) & 0xff, (n >>> 24) & 0xff];
}

function readLe32(b: Uint8Array, at: number): number {
  return (b[at] | (b[at + 1] << 8) | (b[at + 2] << 16) | (b[at + 3] << 24)) >>> 0;
}

/** Numbers a page and signs it again, in place. */
function seal(page: Uint8Array, sequence: number): Uint8Array {
  page.set(le32(sequence), 18);
  page.fill(0, 22, 26);
  let crc = 0;
  for (let i = 0; i < page.length; i++) crc = ((crc << 8) ^ CRC[((crc >>> 24) ^ page[i]) & 0xff]) >>> 0;
  page.set(le32(crc), 22);
  return page;
}

/** Length of the page starting at `at`, 0 if it is not all there, -1 if it is no page. */
function pageLength(b: Uint8Array, at: number): number {
  if (at + 27 > b.length) return 0;
  if (b[at] !== 0x4f || b[at + 1] !== 0x67 || b[at + 2] !== 0x67 || b[at + 3] !== 0x53) return -1;
  const segments = b[at + 26];
  if (at + 27 + segments > b.length) return 0;
  let length = 27 + segments;
  for (let i = 0; i < segments; i++) length += b[at + 27 + i];
  return at + length > b.length ? 0 : length;
}

function opusTags(packet: Uint8Array, song: Song, cover?: Uint8Array): Uint8Array | null {
  if (String.fromCharCode(...packet.subarray(0, 8)) !== 'OpusTags') return null;
  let at = 12 + readLe32(packet, 8);
  const listAt = at;
  const count = readLe32(packet, at);
  at += 4;
  const have = new Set<string>();
  for (let i = 0; i < count; i++) {
    if (at + 4 > packet.length) return null;
    const length = readLe32(packet, at);
    if (at + 4 + length > packet.length) return null;
    const entry = packet.subarray(at + 4, at + 4 + length);
    const eq = entry.indexOf(0x3d);
    if (eq > 0 && eq < 64) have.add(String.fromCharCode(...entry.subarray(0, eq)).toUpperCase());
    at += 4 + length;
  }
  // The same fields under the names ffmpeg writes them with.
  const also: Record<string, string> = { ALBUM_ARTIST: 'ALBUMARTIST', TRACK: 'TRACKNUMBER', DISC: 'DISCNUMBER', YEAR: 'DATE' };
  for (const [name, key] of Object.entries(also)) if (have.has(name)) have.add(key);
  const utf8 = new TextEncoder();
  const added: Uint8Array[] = fields(song)
    .filter(([, key]) => !have.has(key))
    .map(([, key, value]) => utf8.encode(`${key}=${value}`));
  if (cover && !have.has('METADATA_BLOCK_PICTURE')) {
    // FLAC's own picture block, big-endian: front cover, type, no description
    // and no dimensions, which readers take from the image.
    const be = (n: number) => sizeBytes(n, 8);
    const mime = ascii(imageMime(cover));
    const lead = [...be(3), ...be(mime.length), ...mime, ...new Array<number>(20).fill(0), ...be(cover.length)];
    const block = concat([Uint8Array.from(lead), cover]);
    added.push(ascii(`METADATA_BLOCK_PICTURE=${uint8ToBase64(block)}`));
  }
  return concat([
    packet.subarray(0, listAt),
    Uint8Array.from(le32(count + added.length)),
    packet.subarray(listAt + 4, at),
    ...added.flatMap((a) => [Uint8Array.from(le32(a.length)), a]),
  ]);
}

/** One packet over as many pages as it takes. */
function pagesOf(packet: Uint8Array, serial: Uint8Array, first: number): Uint8Array[] {
  const lacing: number[] = [];
  for (let left = packet.length; ; left -= 255) {
    lacing.push(Math.min(left, 255));
    if (left < 255) break;
  }
  const pages: Uint8Array[] = [];
  let at = 0;
  for (let i = 0; i < lacing.length; i += 255) {
    const segments = lacing.slice(i, i + 255);
    const length = segments.reduce((a, b) => a + b, 0);
    const ends = i + 255 >= lacing.length;
    const header = concat([
      ascii('OggS'),
      // A page no packet ends on has no position: all ones.
      Uint8Array.from([0, i > 0 ? 1 : 0, ...new Array<number>(8).fill(ends ? 0 : 0xff)]),
      serial,
      new Uint8Array(8),
      Uint8Array.from([segments.length, ...segments]),
    ]);
    pages.push(seal(concat([header, packet.subarray(at, at + length)]), first + pages.length));
    at += length;
  }
  return pages;
}

function opusTagger(song: Song, cover?: Uint8Array): Tagger {
  let rest: Uint8Array = EMPTY;
  let page = 0;
  /** The comment packet, and the pages it came in, until it is whole. */
  let packet: Uint8Array[] | null = [];
  let held: Uint8Array[] = [];
  /** How far the page numbers moved. */
  let shift = 0;
  let asIs = false;

  return {
    push: (chunk) => {
      if (asIs) return chunk;
      const data = rest.length > 0 ? concat([rest, chunk]) : chunk;
      const out: Uint8Array[] = [];
      let at = 0;
      for (;;) {
        const length = pageLength(data, at);
        if (length === 0) break;
        if (length < 0) {
          asIs = true;
          rest = EMPTY;
          return concat([...out, ...held.splice(0), data.subarray(at)]);
        }
        const one = data.slice(at, at + length);
        at += length;
        if (page++ === 0) {
          out.push(one);
        } else if (packet) {
          held.push(one);
          const segments = one[26];
          packet.push(one.subarray(27 + segments));
          if (one[26 + segments] < 255) {
            const made = opusTags(concat(packet), song, cover);
            const pages = made ? pagesOf(made, one.subarray(14, 18), 1) : held;
            shift = pages.length - held.length;
            out.push(...pages);
            packet = null;
            held = [];
          }
        } else {
          out.push(shift ? seal(one, readLe32(one, 18) + shift) : one);
        }
      }
      rest = data.slice(at);
      return concat(out);
    },
    finish: () => concat([...held, rest]),
  };
}

/** What completes a converted file of this kind; null when there is no way to. */
export function taggerFor(ext: string, song: Song, cover?: Uint8Array): Tagger | null {
  if (ext === 'mp3' || ext === 'aac') return id3Tagger(song, cover);
  if (ext === 'opus') return opusTagger(song, cover);
  return null;
}
