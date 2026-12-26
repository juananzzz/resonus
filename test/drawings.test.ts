import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { crc32, inflateSync } from 'node:zlib';

import { folderColors } from '@/lib/folderColors';
import { genreColors } from '@/lib/genreTints';
import { flatPng } from '@/lib/flatPng';
import { stationLook, stationOf, stationShapes } from '@/lib/stationLook';

describe('genreColors', () => {
  it('gives a genre the same color every time, and its own to another', () => {
    assert.deepEqual(genreColors('Rock'), genreColors('Rock'));
    assert.notEqual(genreColors('Rock').card, genreColors('Jazz').card);
  });
  it('writes darker than the card', () => {
    const light = (c: string) => Number(/([\d.]+)%\)$/.exec(c)?.[1]);
    for (const name of ['Rock', 'Jazz', 'Pop', '', 'Ambient']) {
      const { card, ink } = genreColors(name);
      assert.ok(light(ink) < light(card), name);
    }
  });
});

describe('stationLook', () => {
  it('is the same for the same station and tells others apart', () => {
    assert.deepEqual(stationLook('a1'), stationLook('a1'));
    const looks = new Set(Array.from({ length: 40 }, (_, i) => stationLook(`s${i}`).body));
    assert.ok(looks.size >= 6);
  });
});

describe('stationOf', () => {
  it('is only for live stations', () => {
    assert.equal(stationOf({ id: 'r', url: 'http://a/live' }), 'r');
    assert.equal(stationOf({ id: 'e', url: 'http://a/e.mp3', vod: true, podcastChannelId: 'c' }), undefined);
    assert.equal(stationOf({ id: 's' }), undefined);
    assert.equal(stationOf(null), undefined);
  });
});

describe('folderColors', () => {
  it('gives a folder the same colors each time, the back always a full hex', () => {
    assert.deepEqual(folderColors('f1'), folderColors('f1'));
    for (let i = 0; i < 40; i++) assert.match(folderColors(`f${i}`).back, /^#[0-9a-f]{6}$/);
  });
});

describe('flatPng', () => {
  it('writes a file any reader takes, with the drawing in it', () => {
    const side = 384;
    const png = Buffer.from(flatPng(stationLook('a1').body, stationShapes('a1'), side));
    const chunks: Record<string, Buffer> = {};
    for (let o = 8; o < png.length; ) {
      const n = png.readUInt32BE(o);
      const body = png.subarray(o + 4, o + 8 + n);
      assert.equal(png.readUInt32BE(o + 8 + n), crc32(body));
      chunks[body.toString('latin1', 0, 4)] = body.subarray(4);
      o += n + 12;
    }
    // Inflating also checks the sum at the end.
    const raw = inflateSync(chunks.IDAT);
    assert.equal(raw.length, (side + 1) * side);
    const at = (x: number, y: number) => {
      const i = raw[Math.round(y * 3.84) * (side + 1) + 1 + Math.round(x * 3.84)] * 3;
      return `#${chunks.PLTE.subarray(i, i + 3).toString('hex').toUpperCase()}`;
    };
    assert.equal(at(3, 3), stationLook('a1').body);
    assert.equal(at(12, 50), '#F7EAD0');
    assert.equal(at(24, 76), '#10242B');
  });
});
