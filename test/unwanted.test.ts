/** What is left out for its rating (src/lib/unwanted.ts). */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import type { Album, Song } from '@/api/subsonic';
import { albumIsLow, artistIsLow, fillWanted, forShuffle, mergeRatings, songIsLow, type Ratings } from '@/lib/unwanted';

const none: Ratings = { artists: {}, albums: {}, songs: {} };
const with_ = (r: Partial<Ratings>): Ratings => ({ ...none, ...r });
const song = (id: string, extra: Partial<Song> = {}) =>
  ({ id, title: id, artistId: 'ar1', albumId: 'al1', ...extra }) as Song;
const ids = (songs: Song[]) => songs.map((s) => s.id);

describe('songIsLow', () => {
  it('goes by the song, its album and its artist', () => {
    assert.equal(songIsLow(song('a', { userRating: 1 }), none, 1), true);
    assert.equal(songIsLow(song('a'), with_({ albums: { al1: 1 } }), 1), true);
    assert.equal(songIsLow(song('a'), with_({ artists: { ar1: 1 } }), 1), true);
    assert.equal(songIsLow(song('a', { userRating: 2 }), with_({ artists: { ar1: 3 } }), 1), false);
  });
  it('a low artist wins over a song rated high', () => {
    assert.equal(songIsLow(song('a', { userRating: 5 }), with_({ artists: { ar1: 1 } }), 1), true);
  });
  it('never leaves out what has no rating, nor anything when off', () => {
    assert.equal(songIsLow(song('a', { userRating: 0 }), none, 4), false);
    assert.equal(songIsLow(song('a'), none, 4), false);
    assert.equal(songIsLow(song('a', { userRating: 1 }), with_({ artists: { ar1: 1 } }), 0), false);
  });
  it('the rating set here wins over the one the song came with', () => {
    assert.equal(songIsLow(song('a', { userRating: 1 }), with_({ songs: { a: 0 } }), 1), false);
    assert.equal(songIsLow(song('a', { userRating: 5 }), with_({ songs: { a: 1 } }), 1), true);
  });
  it('counts the album artist, not the guests', () => {
    const r = with_({ artists: { va: 1, guest: 1 } });
    assert.equal(songIsLow(song('a', { albumArtists: [{ id: 'va', name: 'VA' }] }), r, 1), true);
    assert.equal(songIsLow(song('a', { artists: [{ id: 'ar1', name: 'A' }, { id: 'guest', name: 'G' }] }), r, 1), false);
  });
  it('spares the artist that was asked for, not their bad songs', () => {
    const r = with_({ artists: { ar1: 1 } });
    assert.equal(songIsLow(song('a'), r, 1, 'ar1'), false);
    assert.equal(songIsLow(song('a', { userRating: 1 }), r, 1, 'ar1'), true);
  });
  it('leaves a radio station and an episode alone', () => {
    assert.equal(songIsLow({ id: 'x', title: 'x' } as Song, with_({ artists: { ar1: 1 } }), 4), false);
  });
});

describe('albumIsLow and artistIsLow', () => {
  it('go by the album or by whose it is', () => {
    const al = { id: 'al1', name: 'A', artistId: 'ar1' } as Album;
    assert.equal(albumIsLow(al, with_({ albums: { al1: 2 } }), 2), true);
    assert.equal(albumIsLow(al, with_({ albums: { al1: 3 } }), 2), false);
    assert.equal(albumIsLow(al, with_({ artists: { ar1: 1 } }), 2), true);
    assert.equal(albumIsLow({ ...al, userRating: 1 }, none, 2), true);
    assert.equal(albumIsLow(al, with_({ artists: { ar1: 1 } }), 0), false);
    assert.equal(artistIsLow({ id: 'ar1', userRating: 1 }, none, 1), true);
    assert.equal(artistIsLow({ id: 'ar1', userRating: 1 }, with_({ artists: { ar1: 4 } }), 1), false);
  });
});

describe('forShuffle', () => {
  const songs = [song('a'), song('b', { userRating: 1 }), song('c', { artistId: 'ar2', albumId: 'al2' })];
  it('takes the low ones out', () => {
    assert.deepEqual(ids(forShuffle(songs, none, 1)), ['a', 'c']);
    assert.deepEqual(ids(forShuffle(songs, with_({ artists: { ar1: 1 } }), 1)), ['c']);
  });
  it('is the same list when nothing is low or the filter is off', () => {
    assert.equal(forShuffle(songs, none, 0), songs);
    assert.equal(forShuffle([songs[0]], none, 4)[0], songs[0]);
  });
  it('an artist rated low can still be shuffled, without their bad songs', () => {
    assert.deepEqual(ids(forShuffle(songs.slice(0, 2), with_({ artists: { ar1: 1 } }), 1)), ['a']);
  });
  it('an album rated low can still be shuffled', () => {
    assert.deepEqual(ids(forShuffle(songs.slice(0, 2), with_({ albums: { al1: 1 } }), 1)), ['a']);
  });
  it('plays everything when everything is low', () => {
    assert.deepEqual(ids(forShuffle([songs[1]], none, 1)), ['b']);
    assert.deepEqual(forShuffle([], none, 1), []);
  });
});

describe('fillWanted', () => {
  const pages = (all: Song[][]) => {
    let i = 0;
    const asked: number[] = [];
    return { asked, ask: async (n: number) => (asked.push(n), all[i++] ?? []) };
  };
  const good = (s: Song) => s.userRating !== 1;
  const many = (from: number, n: number, low: number) =>
    Array.from({ length: n }, (_, i) => song(`s${from + i}`, i < low ? { userRating: 1 } : {}));

  it('asks once when that is enough', async () => {
    const p = pages([many(0, 10, 1)]);
    assert.equal((await fillWanted(10, p.ask, good)).length, 9);
    assert.equal(p.asked.length, 1);
  });
  it('asks again for what is missing, without repeats', async () => {
    const p = pages([many(0, 10, 5), many(5, 10, 0)]);
    const out = await fillWanted(10, p.ask, good);
    assert.equal(new Set(ids(out)).size, out.length);
    assert.equal(p.asked.length, 3 - (out.length >= 9 ? 1 : 0));
    assert.ok(out.every(good));
  });
  it('stops on a small library, and after three rounds', async () => {
    const small = pages([many(0, 3, 3)]);
    assert.deepEqual(await fillWanted(10, small.ask, good), []);
    assert.equal(small.asked.length, 1);
    const bad = pages([many(0, 10, 10), many(10, 10, 10), many(20, 10, 10), many(30, 10, 0)]);
    assert.deepEqual(await fillWanted(10, bad.ask, good), []);
    assert.equal(bad.asked.length, 3);
  });
  it('a first failure is a failure, a later one is not', async () => {
    await assert.rejects(fillWanted(10, async () => { throw new Error('x'); }, good));
    let n = 0;
    const out = await fillWanted(10, async () => { if (n++) throw new Error('x'); return many(0, 10, 5); }, good);
    assert.equal(out.length, 5);
  });
});

describe('mergeRatings', () => {
  it('takes the answer, except for what was rated here meanwhile', () => {
    assert.deepEqual(mergeRatings({ a: 1, b: 2 }, { a: 3, c: 4 }, []), { a: 3, c: 4 });
    assert.deepEqual(mergeRatings({ a: 1 }, { a: 3, b: 5 }, ['a', 'b']), { a: 1, b: 5 });
  });
  it('remembers what was set back to none', () => {
    assert.deepEqual(mergeRatings({ a: 0, b: 0 }, { b: 2 }, []), { a: 0, b: 2 });
    assert.deepEqual(mergeRatings({ b: 0 }, { b: 2 }, ['b']), { b: 0 });
    assert.equal(artistIsLow({ id: 'x', userRating: 1 }, with_({ artists: { x: 0 } }), 1), false);
  });
  it('keeps what was known when the server cannot say', () => {
    const before = { a: 1 };
    assert.equal(mergeRatings(before, null, []), before);
  });
});
