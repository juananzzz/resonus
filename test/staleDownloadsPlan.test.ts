/** Matching stale downloads to their new ids (src/lib/staleDownloadsPlan.ts). */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import type { Album, Song } from '@/api/subsonic';
import { matchSongs, pickAlbum, planAlbum } from '@/lib/staleDownloadsPlan';

const artist = { id: 'ar1', name: 'Polymorphic Code' };

function song(id: string, albumId: string, track: number, title: string, extra: Partial<Song> = {}): Song {
  return {
    id,
    albumId,
    title,
    track,
    discNumber: 1,
    duration: 200,
    album: 'Handshake',
    artist: artist.name,
    albumArtists: [artist],
    ...extra,
  } as Song;
}

const oldSongs = [song('o1', 'oldA', 1, 'One'), song('o2', 'oldA', 2, 'Two')];
const newSongs = [song('n1', 'newA', 1, 'One'), song('n2', 'newA', 2, 'Two')];
const newAlbum = { id: 'newA', name: 'Handshake', artist: artist.name, artistId: 'ar1' } as Album;

describe('pickAlbum', () => {
  it('finds the same album under its new id', () => {
    assert.equal(pickAlbum('oldA', oldSongs, [newAlbum])?.id, 'newA');
  });

  it('never picks the old album itself', () => {
    assert.equal(pickAlbum('oldA', oldSongs, [{ ...newAlbum, id: 'oldA' }]), null);
  });

  it('does not guess between two candidates', () => {
    assert.equal(pickAlbum('oldA', oldSongs, [newAlbum, { ...newAlbum, id: 'other' }]), null);
  });

  it('rejects another artist with an album of the same name', () => {
    assert.equal(pickAlbum('oldA', oldSongs, [{ ...newAlbum, artistId: 'ar2', artist: 'Someone' }]), null);
  });
});

describe('matchSongs', () => {
  it('matches by disc, track and title', () => {
    assert.deepEqual([...matchSongs(oldSongs, newSongs)], [['o1', 'n1'], ['o2', 'n2']]);
  });

  it('skips a song whose length differs', () => {
    const m = matchSongs(oldSongs, [newSongs[0], { ...newSongs[1], duration: 260 }]);
    assert.equal(m.has('o2'), false);
  });

  it('skips a key two new songs share', () => {
    const m = matchSongs(oldSongs, [...newSongs, { ...newSongs[0], id: 'n1b' }]);
    assert.equal(m.has('o1'), false);
    assert.equal(m.get('o2'), 'n2');
  });
});

describe('planAlbum', () => {
  it('renames the whole album when nothing new is downloaded', () => {
    const plan = planAlbum('oldA', oldSongs, newAlbum, newSongs, new Set(['o1', 'o2']), new Set(['oldA']));
    assert.deepEqual(plan.duplicates, []);
    assert.deepEqual([...(plan.remap ?? [])], [['o1', 'n1'], ['o2', 'n2'], ['oldA', 'newA']]);
  });

  it('deletes only the old copies already downloaded again', () => {
    const plan = planAlbum('oldA', oldSongs, newAlbum, newSongs, new Set(['o1', 'o2', 'n1']), new Set(['oldA', 'newA']));
    assert.deepEqual(plan.duplicates, ['o1']);
    assert.equal(plan.remap, null);
  });

  it('touches nothing without a certain album', () => {
    const plan = planAlbum('oldA', oldSongs, null, [], new Set(['o1', 'n1']), new Set());
    assert.deepEqual(plan, { duplicates: [], remap: null });
  });

  it('does not rename an album that only partly matched', () => {
    const plan = planAlbum('oldA', oldSongs, newAlbum, [newSongs[0]], new Set(['o1', 'o2']), new Set(['oldA']));
    assert.equal(plan.remap, null);
  });
});
