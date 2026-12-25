/** The queue screen's list: section titles as items, and where a drop lands. */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import type { Song } from '@/api/subsonic';
import { dropPosition, queueItems } from '@/lib/queueItems';

const queue = ['a', 'b', 'c', 'd', 'e'].map((id): Song => ({ id, title: id }));
const keys = queue.map((s) => s.id);
/** b playing, c added by hand, d and e from the source. */
const titles: Record<number, string> = { 0: 'Previous', 1: 'Now', 2: 'Next', 3: 'From' };
const list = (start: number) => queueItems(queue, start, keys, (abs) => titles[abs] ?? null);
const drawn = (start: number) => list(start).map((it) => ('song' in it ? it.song.id : `[${it.title}]`)).join(' ');

describe('queueItems', () => {
  it('puts each title before the first song of its section', () => {
    assert.equal(drawn(0), '[Previous] a [Now] b [Next] c [From] d e');
  });
  it('starts at the current song when the played ones are hidden', () => {
    assert.equal(drawn(2), '[Next] c [From] d e');
  });
  it('gives every item its own key, and no gap over the first', () => {
    const items = list(0);
    assert.equal(new Set(items.map((i) => i.key)).size, items.length);
    assert.deepEqual(items.flatMap((i) => ('title' in i ? [i.gap] : [])), [false, true, true, true]);
  });
});

describe('dropPosition', () => {
  // Items: 0 [Now] 1 b 2 [Next] 3 c 4 [From] 5 d 6 e, from queue position 1.
  const items = list(1);
  it('does not count the titles it passes', () => {
    assert.equal(dropPosition(items, 1, 5, 6), 4); // d under e
    assert.equal(dropPosition(items, 1, 6, 3), 2); // e before c
    assert.equal(dropPosition(items, 1, 3, 6), 4); // c to the end
  });
  it('is no move when only its own title was crossed', () => {
    assert.equal(dropPosition(items, 1, 5, 4), 3);
    assert.equal(dropPosition(items, 1, 3, 2), 2);
  });
  it('can go over everything', () => {
    assert.equal(dropPosition(items, 1, 6, 0), 1);
  });
});
