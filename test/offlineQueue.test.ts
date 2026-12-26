import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { beforeEach, describe, it } from 'node:test';

type Auth = { username: string } | null;
const state = {
  auth: null as Auth,
  listeners: [] as ((s: { auth: Auth }, prev: { auth: Auth }) => void)[],
  files: {} as Record<string, string>,
  /** Holds a read back until it is let go. */
  gate: Promise.resolve() as Promise<unknown>,
};
Object.assign(globalThis, { __outboxTest: state });
const stub = (code: string) => `data:text/javascript,${encodeURIComponent(code)}`;
const prelude = 'const s=globalThis.__outboxTest;';
const hooks = registerHooks({ resolve(name, context, next) {
  const modules: Record<string, string> = {
    'expo-file-system/legacy': prelude + `
      export const documentDirectory='';
      export async function getInfoAsync(f){await s.gate;return {exists:f in s.files}}
      export async function readAsStringAsync(f){return s.files[f]}
      export async function writeAsStringAsync(f,t){s.files[f]=t}
      export async function makeDirectoryAsync(){}`,
    '@/api/subsonic': '',
    '@/lib/localLibrary': 'export const hashKey=k=>k;',
    '@/lib/navidromeRemap': 'export const remapOutbox=d=>d;',
    '@/lib/serverUrls': 'export const primaryUrl=()=>"server";',
    './auth': prelude + 'export const useAuthStore={getState:()=>({auth:s.auth}),subscribe:f=>s.listeners.push(f)};',
  };
  return name in modules ? { shortCircuit: true, url: stub(modules[name]) } : next(name, context);
} });
const { useOfflineQueue } = await import('@/store/offlineQueue');
hooks.deregister();

const file = (user: string) => `offline-queue/server|${user}.json`;
const saved = (user: string) => JSON.parse(state.files[file(user)] ?? '{}');
const settle = () => new Promise((r) => setTimeout(r, 10));

function signIn(username: string | null) {
  const prev = { auth: state.auth };
  state.auth = username ? { username } : null;
  for (const l of state.listeners) l({ auth: state.auth }, prev);
}

describe('Offline queue across profiles', () => {
  beforeEach(async () => {
    signIn(null);
    await settle();
    Object.assign(state, { files: {}, gate: Promise.resolve() });
    useOfflineQueue.setState({ data: {}, loadedFile: null });
  });

  it('a change made right after switching goes to the new profile', async () => {
    signIn('ana');
    await useOfflineQueue.getState().load();
    useOfflineQueue.getState().setFav('a', 'song', true);
    await settle();
    signIn('bob');
    useOfflineQueue.getState().setFav('b', 'song', true); // its queue is not read yet
    await settle();
    assert.deepEqual(Object.keys(saved('ana').favs), ['a']);
    assert.deepEqual(Object.keys(saved('bob').favs), ['b']);
    assert.deepEqual(Object.keys(useOfflineQueue.getState().data.favs ?? {}), ['b']);
  });

  it('a change made right before switching still reaches its own file', async () => {
    signIn('ana');
    await useOfflineQueue.getState().load();
    useOfflineQueue.getState().setFav('a', 'song', true);
    signIn('bob');
    await useOfflineQueue.getState().load();
    await settle();
    assert.deepEqual(Object.keys(saved('ana').favs), ['a']);
    assert.equal(state.files[file('bob')], undefined);
  });

  it('keeps what the file already had, and what came while it was read', async () => {
    state.files[file('ana')] = JSON.stringify({ favs: { old: { type: 'song', starred: true } } });
    signIn('ana');
    useOfflineQueue.getState().setFav('new', 'song', true);
    await settle();
    assert.deepEqual(Object.keys(saved('ana').favs).sort(), ['new', 'old']);
  });

  it('renaming a playlist before the file is read keeps the songs put in it', async () => {
    state.files[file('ana')] = JSON.stringify({
      playlists: { p: { songIds: ['1', '2'], base: ['1'] }, tmp_1: { created: true, songIds: ['9'] } },
    });
    signIn('ana');
    useOfflineQueue.getState().setPlaylist('p', { name: 'New' });
    useOfflineQueue.getState().setPlaylist('tmp_1', { songIds: ['9', '8'], base: ['9'] });
    await settle();
    assert.deepEqual(saved('ana').playlists, {
      p: { songIds: ['1', '2'], base: ['1'], name: 'New' },
      tmp_1: { created: true, songIds: ['9', '8'] },
    });
  });

  it('a slow read of the profile left behind does not come back over the new one', async () => {
    state.files[file('ana')] = JSON.stringify({ favs: { a: { type: 'song', starred: true } } });
    let open = () => {};
    state.gate = new Promise<void>((r) => (open = r));
    signIn('ana');
    const slow = useOfflineQueue.getState().load();
    signIn('bob');
    state.gate = Promise.resolve();
    await useOfflineQueue.getState().load();
    open();
    await slow;
    assert.equal(useOfflineQueue.getState().loadedFile, file('bob'));
    assert.deepEqual(useOfflineQueue.getState().data.favs, {});
  });
});
