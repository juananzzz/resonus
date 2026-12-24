/** What the phones of a Jam write to each other, and the arithmetic of it (src/lib/jam.ts). */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import type { Playlist } from '@/api/subsonic';
import {
  byVotes,
  clockOffset,
  comingUp,
  correctionRate,
  expectedAt,
  findRooms,
  heirs,
  isJamList,
  jamLink,
  listeners,
  type JamState,
  listName,
  newCode,
  parseListName,
  parsePost,
  parseState,
  readCode,
  serverTime,
  takeOverAfter,
  writePost,
  writeState,
} from '@/lib/jam';
import { QR_MAX_BYTES, qrRows } from '@/lib/qr';

const state = (over: Partial<JamState> = {}): JamState => ({
  v: 1,
  lead: 'aaaaaa',
  term: 1,
  open: true,
  add: 'all',
  ctl: 'me',
  cur: ['s1', '', 0],
  playing: true,
  pos: 10,
  at: 1_000_000,
  speed: 1,
  dur: 100,
  next: [
    ['s2', 'leo', 2],
    ['s3', '', 0],
  ],
  total: 2,
  members: [{ key: 'aaaaaa', user: 'marta', list: 'p1', ack: 0 }],
  pending: [],
  ...over,
});
const list = (key: string, s: JamState, id = key): Playlist =>
  ({ id, name: listName('K7P4', key), comment: writeState(s), owner: 'marta', changed: '2026-12-22T10:00:00.123456789Z' }) as Playlist;

describe('codes and names', () => {
  it('a code is what readCode takes, bare, spaced or in a link', () => {
    for (let i = 0; i < 50; i++) {
      const code = newCode();
      assert.equal(readCode(code.toLowerCase()), code);
      assert.equal(readCode(jamLink(code)), code);
    }
    assert.equal(readCode(' k7 p4 '), 'K7P4');
    assert.equal(readCode('K7P'), null);
    assert.equal(readCode('K0P4'), null);
    assert.equal(readCode('hello there'), null);
  });
  it('only its own playlists are taken for a Jam', () => {
    assert.deepEqual(parseListName(listName('K7P4', 'abc234')), { code: 'K7P4', key: 'abc234' });
    assert.ok(!isJamList({ name: 'My jam' }));
    assert.ok(!isJamList({ name: '__resonus_jam_ mix' }));
  });
});

describe('what is written', () => {
  it('comes back the same', () => {
    assert.deepEqual(parseState(writeState(state())), { ...state(), out: undefined, reacts: undefined });
    const reacts: JamState['reacts'] = [['bbbbbb', 2, 1, 1_000_000]];
    assert.deepEqual(parseState(writeState(state({ reacts })))!.reacts, reacts);
    assert.deepEqual(parseState(writeState(state({ reacts: [['b', 1, 99, 1]] })))!.reacts, []);
    const post = { votes: ['s2'], asks: [{ n: 1, add: 's9' }], paused: true, reacts: [[1, 0]] as [number, number][] };
    assert.deepEqual(parsePost(writePost(post)), { v: 1, ...post, remote: undefined });
  });
  it('never grows past what a comment takes, and loses the far songs first', () => {
    const next = Array.from({ length: 80 }, (_, i) => [`${i}`.padStart(32, 'x'), 'somebody-with-a-long-name', 3] as [string, string, number]);
    const members = Array.from({ length: 20 }, (_, i) => ({ key: `k${i}`, user: `user${i}`, list: 'x'.repeat(22), ack: 1 }));
    const text = writeState(state({ next, members }));
    assert.ok(text.length <= 3800);
    const back = parseState(text)!;
    assert.equal(back.members.length, 20);
    assert.ok(back.next.length > 3);
    assert.equal(back.next[0][0], next[0][0]);
  });
  it('rubbish is not a state', () => {
    for (const text of [undefined, '', 'nice playlist', '{}', '{"v":1}', '{"v":2,"lead":"a"}', 'null', '[]']) {
      assert.equal(parseState(text), null);
      assert.equal(parsePost(text), null);
    }
    assert.equal(parseState(writePost({ votes: [], asks: [] })), null);
    assert.equal(parsePost(writeState(state())), null);
  });
});

describe('finding a Jam', () => {
  it('the highest term counts, and between equals the one who leads', () => {
    const old = list('aaaaaa', state({ lead: 'bbbbbb', term: 2 }), 'old');
    const now = list('bbbbbb', state({ lead: 'bbbbbb', term: 2 }), 'new');
    assert.equal(findRooms([old, now])[0].list, 'new');
    assert.equal(findRooms([now, old])[0].list, 'new');
    assert.equal(findRooms([list('cccccc', state(), 'x'), old])[0].list, 'old');
  });
  it('two that took over at once: the same one for everybody', () => {
    const a = list('bbbbbb', state({ lead: 'bbbbbb', term: 3 }), 'a');
    const b = list('cccccc', state({ lead: 'cccccc', term: 3 }), 'b');
    assert.equal(findRooms([a, b])[0].list, 'a');
    assert.equal(findRooms([b, a])[0].list, 'a');
  });
  it('who takes over: who is listening first, one at a time', () => {
    const m = (key: string, paused?: boolean) => ({ key, user: key, list: key, ack: 0, paused });
    const s = state({ members: [m('aaaaaa'), m('b', true), m('c'), m('d')] });
    assert.deepEqual(heirs(s).map((x) => x.key), ['c', 'd', 'b']);
    assert.ok(takeOverAfter(s, 'c')! < takeOverAfter(s, 'd')!);
    assert.ok(takeOverAfter(s, 'c')! < takeOverAfter({ ...s, playing: false }, 'c')!);
    assert.equal(takeOverAfter(s, 'aaaaaa'), null);
    assert.equal(takeOverAfter(s, 'x'), null);
  });
  it('never leaves a remote leading, nor counts it as listening', () => {
    const m = (key: string, remote?: boolean) => ({ key, user: key, list: key, ack: 0, paused: remote, remote });
    const members = [m('aaaaaa'), m('b', true), m('c')];
    const s = { ...state(), members };
    assert.deepEqual(heirs(s).map((x) => x.key), ['c']);
    assert.equal(takeOverAfter(s, 'b'), null);
    assert.equal(listeners(members), 2);
    assert.equal(parsePost(writePost({ votes: [], asks: [], paused: true, remote: true }))?.remote, true);
    assert.equal(parsePost(writePost({ votes: [], asks: [] }))?.remote, undefined);
  });
  it('reads the nanoseconds of the server', () => {
    assert.equal(serverTime('2026-12-22T10:00:00.123456789Z'), Date.UTC(2026, 11, 22, 10, 0, 0, 123));
    assert.equal(serverTime('2026-12-22T11:00:00.5+01:00'), Date.UTC(2026, 11, 22, 10, 0, 0, 500));
    assert.equal(serverTime(undefined), 0);
  });
});

describe('keeping time', () => {
  const lengths = (id: string) => ({ s2: 50, s3: 60 })[id];
  it('goes on with the songs that follow', () => {
    assert.deepEqual(expectedAt(state(), 1_005_000, lengths), { i: 0, pos: 15 });
    assert.deepEqual(expectedAt(state(), 1_100_000, lengths), { i: 1, pos: 10 });
    assert.deepEqual(expectedAt(state(), 1_150_000, lengths), { i: 2, pos: 10 });
    assert.deepEqual(expectedAt(state(), 9_000_000, lengths), { i: 2, pos: 60 });
  });
  it('paused stays, and speed counts', () => {
    assert.deepEqual(expectedAt(state({ playing: false }), 9_000_000, lengths), { i: 0, pos: 10 });
    assert.deepEqual(expectedAt(state({ speed: 2 }), 1_005_000, lengths), { i: 0, pos: 20 });
  });
  it('believes the quickest answer about the clock', () => {
    const samples = [
      { sent: 0, got: 400, server: 5350 },
      { sent: 1000, got: 1020, server: 6010 },
    ];
    assert.equal(clockOffset(samples), 5000);
    assert.equal(clockOffset([]), 0);
  });
  it('corrects gently, and stops once it is there', () => {
    assert.equal(correctionRate(0.02, false), 1);
    assert.ok(correctionRate(0.02, true) > 1);
    assert.ok(correctionRate(-0.3, false) < 1);
    assert.ok(correctionRate(5, false) <= 1.06);
    // Every step gets closer: it never swings past.
    let off = 0.6;
    let on = false;
    for (let i = 0; i < 60; i++) {
      const rate = correctionRate(off, on);
      on = rate !== 1;
      const after = off - (rate - 1);
      assert.ok(Math.abs(after) <= Math.abs(off));
      off = after;
    }
    assert.ok(Math.abs(off) < 0.03);
  });
});

describe('the queue', () => {
  it('votes go first and the rest keep their order', () => {
    const songs = ['a', 'b', 'c', 'd'].map((id) => ({ id }));
    const votes: Record<string, number> = { c: 2, d: 1 };
    assert.deepEqual(byVotes(songs, (id) => votes[id] ?? 0).map((s) => s.id), ['c', 'd', 'a', 'b']);
  });
  it('what is coming follows the repeat mode', () => {
    assert.deepEqual(comingUp([1, 2, 3], 1, 'off'), [3]);
    assert.deepEqual(comingUp([1, 2, 3], 1, 'all'), [3, 1, 2]);
    assert.deepEqual(comingUp([1, 2, 3], 1, 'one'), [2, 3]);
    assert.deepEqual(comingUp([], 0, 'all'), []);
  });
});

const QR_HEX =
  '1fc437f 1048e41 175255d 1749b5d 1749c5d 1047741 1fd557f 12100 1df10c4 9bb8e9 ed74ab 112dc50 cc67c3 19e7e7 16dc80b d3a1f3 10d13f1 13b15 1fdf753 1051f13 175a5f9 174a410 1754a1d 1052392 1fdd3db';

describe('the QR', () => {
  // Read back with zbar when it was written; this is that code.
  it('is the one a reader took', () => {
    const rows = qrRows('resonus://jam/K7P4')!;
    assert.equal(rows.length, 25);
    const hex = rows.map((r) => parseInt(r.map(Number).join(''), 2).toString(16)).join(' ');
    assert.equal(hex, QR_HEX);
  });
  it('says when the text does not fit', () => {
    assert.equal(qrRows('x'.repeat(QR_MAX_BYTES + 1)), null);
    assert.equal(qrRows('ñ'), null);
  });
});
