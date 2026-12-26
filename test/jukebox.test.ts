/** Loading songs on the server's jukebox, with one skip on top of another. */
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { beforeEach, describe, it } from 'node:test';

import type { Song } from '@/api/subsonic';

const state = { sent: [] as string[], release: [] as (() => void)[] };
Object.assign(globalThis, { __jukeboxTest: state });
const stub = (code: string) => `data:text/javascript,${encodeURIComponent(code)}`;
const hooks = registerHooks({ resolve(name, context, next) {
  const modules: Record<string, string> = {
    '@/api/subsonic': `
      const s = globalThis.__jukeboxTest;
      const say = (what) => { s.sent.push(what); return Promise.resolve(); };
      export const jukeboxSet = (a, ids) => { s.sent.push('set ' + ids[0]); return new Promise((r) => s.release.push(r)); };
      export const jukeboxStart = () => say('start');
      export const jukeboxStop = () => say('stop');
      export const jukeboxSkip = (a, i, sec) => say('skip ' + sec);
      export const jukeboxAdd = () => say('add');
      export const jukeboxRemove = () => say('remove');
      export const jukeboxSetGain = () => say('gain');
      export const jukeboxStatus = () => new Promise(() => {});
      export const hasJukeboxRole = async () => true;
    `,
    './auth': 'export const useAuthStore={getState:()=>({auth:{serverType:"navidrome"}})};',
    './castMedia': 'export const castStop=()=>{};',
    '@/api/backend': '',
    './upnp': '',
  };
  return name in modules ? { shortCircuit: true, url: stub(modules[name]) } : next(name, context);
} });
const { jukeboxLoad, jukeboxPause, useJukebox } = await import('@/store/jukebox');
hooks.deregister();

const song = (id: string) => ({ id, title: id, duration: 100 }) as Song;
const tick = () => new Promise((r) => setTimeout(r, 0));

describe('jukebox loads', () => {
  beforeEach(() => {
    state.sent = [];
    state.release = [];
    useJukebox.setState({ active: true });
  });

  it('loads and starts', async () => {
    const done = jukeboxLoad(song('a'), true, 30);
    await tick();
    state.release[0]();
    assert.equal(await done, true);
    assert.deepEqual(state.sent, ['set a', 'skip 30', 'start']);
  });

  it('sends the last of several skips after the one on its way, and not those between', async () => {
    const all = [jukeboxLoad(song('a'), true)];
    await tick();
    all.push(jukeboxLoad(song('b'), true), jukeboxLoad(song('c'), true));
    await tick();
    assert.deepEqual(state.sent, ['set a']);
    state.release[0]();
    await tick();
    state.release[1]();
    assert.deepEqual(await Promise.all(all), [true, true, true]);
    assert.deepEqual(state.sent, ['set a', 'set c', 'start']);
  });

  it('stays paused when paused while loading', async () => {
    const done = jukeboxLoad(song('a'), true);
    await tick();
    await jukeboxPause();
    state.release[0]();
    await done;
    assert.equal(state.sent.at(-1), 'stop');
  });
});
