import assert from 'node:assert/strict';
import { test } from 'node:test';

import type { Song } from '@/api/subsonic';
import {
  canEditTracks,
  indicesToRemove,
  membershipOf,
  missingFrom,
  needsFetch,
  presentIn,
  withHidden,
} from '@/lib/playlistMembership';

const song = (id: string) => ({ id }) as Song;

test('a repeated track counts once', () => {
  const present = presentIn(['a', 'b', 'a'], ['a']);
  assert.deepEqual(present, ['a']);
  assert.equal(membershipOf(present, ['a']), 'all');
});

test('a batch can be none, some or all in', () => {
  assert.equal(membershipOf(presentIn(['x'], ['a', 'b']), ['a', 'b']), 'none');
  assert.equal(membershipOf(presentIn(['a'], ['a', 'b']), ['a', 'b']), 'some');
  assert.equal(membershipOf(presentIn(['b', 'a'], ['a', 'b', 'a']), ['a', 'b', 'a']), 'all');
});

test('adding skips what is there and repeats in the batch', () => {
  const ids = missingFrom(['a'], [song('a'), song('b'), song('b')]).map((s) => s.id);
  assert.deepEqual(ids, ['b']);
});

test('removal takes every copy, last first', () => {
  assert.deepEqual(indicesToRemove(['a', 'b', 'a', 'c', 'a'], ['a']), [4, 2, 0]);
  assert.deepEqual(indicesToRemove(['b'], ['a']), []);
});

test('a stored tracklist is fetched only when absent or changed', () => {
  assert.equal(needsFetch({ id: 'p' }, {}), true);
  assert.equal(needsFetch({ id: 'p' }, { p: undefined }), false);
  assert.equal(needsFetch({ id: 'p', changed: '2' }, { p: '1' }), true);
  assert.equal(needsFetch({ id: 'p', changed: '1' }, { p: '1' }), false);
});

test('only editable playlists are targets', () => {
  assert.equal(canEditTracks({}, undefined), true);
  assert.equal(canEditTracks({ owner: 'me' }, 'me'), true);
  assert.equal(canEditTracks({ owner: 'them' }, 'me'), false);
  assert.equal(canEditTracks({ owner: 'me', readonly: true }, 'me'), false);
});

test('the owner the server stores is you in another case (#373)', () => {
  // Logged in as "Juan", server answering "juan": every list was somebody
  // else's, so the picker had nothing to offer.
  assert.equal(canEditTracks({ owner: 'juan' }, 'Juan'), true);
  assert.equal(canEditTracks({ owner: 'JUAN ' }, 'juan'), true);
  assert.equal(canEditTracks({ owner: 'José' }, 'Jose'), false);
  assert.equal(canEditTracks({ owner: 'juan' }, undefined), false);
});

test('withHidden keeps what the screen was not showing', () => {
  const w = (whole: string, shown: string, next: string) =>
    withHidden([...whole], [...shown], [...next]).join('');
  assert.equal(w('abc', 'abc', 'cab'), 'cab');
  assert.equal(w('aXbYc', 'abc', 'cba'), 'cXbYa');
  assert.equal(w('aXbYc', 'abc', 'bc'), 'XbYc');
  assert.equal(w('aXbYc', 'abc', ''), 'XY');
  // Two copies, one taken out.
  assert.equal(w('aXab', 'aab', 'ab'), 'Xab');
  // Nothing known of the list: only added to.
  assert.equal(w('abc', '', 'X'), 'abcX');
  // Added elsewhere meanwhile, or nothing stored yet.
  assert.equal(w('abN', 'ab', 'ba'), 'baN');
  assert.equal(w('', 'ab', 'ba'), 'ba');
});
