/** Who else is listening on the server (src/lib/listeningNow.ts). */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import type { NowPlayingEntry, Song } from '@/api/subsonic';
import { othersListening } from '@/lib/listeningNow';

const entry = (username: string, id: string, extra: Partial<NowPlayingEntry> = {}): NowPlayingEntry => ({
  song: { id, title: id } as Song,
  username,
  minutesAgo: 0,
  state: 'playing',
  ...extra,
});
const shown = (entries: NowPlayingEntry[], me = 'me') =>
  othersListening(entries, me).map((e) => `${e.username}:${e.song.id}`);

describe('othersListening', () => {
  it('leaves this user out, however the name was typed', () => {
    assert.deepEqual(shown([entry('me', 'a'), entry('ana', 'b')], 'Me'), ['ana:b']);
  });
  it('shows each user once, playing before paused and the latest first', () => {
    assert.deepEqual(
      shown([
        entry('ana', 'a', { state: 'paused' }),
        entry('ana', 'b', { minutesAgo: 3 }),
        entry('ben', 'c', { minutesAgo: 1 }),
        entry('eva', 'd', { state: 'paused' }),
      ]),
      ['ben:c', 'ana:b', 'eva:d'],
    );
  });
  it('leaves out who stopped, and an old entry on a server that reports no state', () => {
    assert.deepEqual(
      shown([
        entry('ana', 'a', { state: 'stopped' }),
        entry('ben', 'b', { state: undefined, minutesAgo: 11 }),
        entry('eva', 'c', { state: undefined, minutesAgo: 4 }),
        entry('leo', 'd', { minutesAgo: 45 }),
      ]),
      ['eva:c', 'leo:d'],
    );
  });
  it('leaves out what has no song of the server behind it, and entries with no name', () => {
    const radio = entry('ana', 'r');
    radio.song = { ...radio.song, url: 'https://radio.example/stream' };
    assert.deepEqual(shown([radio, entry('', 'x')]), []);
  });
});
