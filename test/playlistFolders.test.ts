/** Folders for playlists: each in one at most, and nothing lost on the way. */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { filed, folderOf, folderPlayed, moveTo, parseFolders, remapFolders } from '@/lib/playlistFolders';

const two = () => [
  { id: 'f1', name: 'Gym', created: 1, playlists: ['a', 'b'] },
  { id: 'f2', name: 'Car', created: 2, playlists: ['c'] },
];

describe('Playlist folders', () => {
  it('moves a playlist from one folder to another, never in both', () => {
    const after = moveTo(two(), 'a', 'f2');
    assert.deepEqual(after.map((f) => f.playlists), [['b'], ['c', 'a']]);
    assert.equal(folderOf(after, 'a')?.id, 'f2');
  });
  it('takes one out, and leaves it alone where it already is', () => {
    assert.deepEqual([...filed(moveTo(two(), 'a', null))], ['b', 'c']);
    assert.deepEqual(moveTo(two(), 'a', 'f1'), two());
  });
  it('follows the ids the server renames, without repeating them', () => {
    const after = remapFolders(two(), (id) => (id === 'b' ? 'a' : id));
    assert.deepEqual(after[0].playlists, ['a']);
  });
  it('counts as played when anything in it was', () => {
    const [gym] = two();
    assert.equal(folderPlayed(gym, { '/playlist/b': 7, '/playlist/c': 9 }), 7);
    assert.equal(folderPlayed(gym, { '/playlist-folder/f1': 8, '/playlist/b': 7 }), 8);
    assert.equal(folderPlayed({ ...gym, playlists: [] }, {}), 0);
  });
  it('reads what was stored and drops what is not a folder', () => {
    assert.deepEqual(parseFolders(null), []);
    assert.deepEqual(parseFolders('{}'), []);
    assert.deepEqual(parseFolders(JSON.stringify([...two(), null, { id: 'x' }])), two());
  });
});
