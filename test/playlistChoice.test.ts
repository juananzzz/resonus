/** What the "Add to a playlist" sheet lists. */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { playlistChoice } from '@/lib/playlistChoice';

const lists = ['Café', 'Dinner', 'Gym', 'Party', 'Rainy', 'Road trip', 'Sleep', 'Work'].map((name) => ({
  id: name.toLowerCase(),
  name,
}));
const names = (l: { name: string }[]) => l.map((p) => p.name);

describe('playlistChoice', () => {
  it('leaves a short list as it is', () => {
    const c = playlistChoice(lists.slice(0, 6), ['gym'], '');
    assert.equal(c.searchable, false);
    assert.deepEqual(c.recent, []);
    assert.equal(c.rest.length, 6);
  });
  it('puts three recents on top, once, skipping the ones that are gone', () => {
    const c = playlistChoice(lists, ['work', 'deleted', 'gym', 'party', 'sleep'], '');
    assert.deepEqual(names(c.recent), ['Work', 'Gym', 'Party']);
    assert.deepEqual(names(c.rest), ['Café', 'Dinner', 'Rainy', 'Road trip', 'Sleep']);
  });
  it('searches all of them, accents or not', () => {
    const c = playlistChoice(lists, ['work'], 'cafe');
    assert.deepEqual(c.recent, []);
    assert.deepEqual(names(c.rest), ['Café']);
    assert.deepEqual(names(playlistChoice(lists, ['work'], 'wor').rest), ['Work']);
  });
});
