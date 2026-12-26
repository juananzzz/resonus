/** The artists list and the stations are asked for only when it pays. */
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { beforeEach, describe, it } from 'node:test';

const state = {
  asked: 0,
  scan: { scanning: false, count: 1, lastScan: 'mon' } as { scanning: boolean; count: number; lastScan?: string } | null,
  cache: undefined as unknown,
  offline: false,
  down: false,
  disk: {} as Record<string, string>,
};
Object.assign(globalThis, { __artistsTest: state });
const stub = (code: string) => `data:text/javascript,${encodeURIComponent('const s=globalThis.__artistsTest;' + code)}`;
const hooks = registerHooks({ resolve(name, context, next) {
  const modules: Record<string, string> = {
    '@/api/backend': `
      export async function getScanStatus(){if(!s.scan)throw new Error('403');return s.scan}
      export async function getRadioStations(){if(s.down)throw new Error('down');return [{id:'r'}]}`,
    '@/api/data': 'export async function getArtists(){s.asked++;return [{id:"a"+s.asked}]}',
    '@/lib/query': 'export const queryClient={getQueryData:()=>s.cache};',
    '@/lib/localLibrary': 'export const hashKey=k=>k;',
    '@/lib/storage': 'export const getItem=async k=>s.disk[k]??null;export const setItem=async(k,v)=>{s.disk[k]=v};',
    '@/store/auth': 'export const profileScopeId=()=>"me";export const useAuthStore={getState:()=>({auth:{},offline:s.offline})};',
    '@/store/libraries': 'export const enabledFolderIds=()=>undefined;',
  };
  return name in modules ? { shortCircuit: true, url: stub(modules[name]) } : next(name, context);
} });
const { loadAllArtists } = await import('@/lib/allArtists');
const { loadStations } = await import('@/lib/stations');
hooks.deregister();

const load = async () => (state.cache = await loadAllArtists());

describe('All the artists', () => {
  beforeEach(async () => {
    Object.assign(state, { scan: { scanning: false, count: 1, lastScan: 'mon' }, cache: undefined });
    await load();
    state.asked = 0;
  });

  it('reuses the list until the server scans again', async () => {
    await load();
    assert.equal(state.asked, 0);
    state.scan = { scanning: false, count: 2, lastScan: 'tue' };
    await load();
    assert.equal(state.asked, 1);
  });

  it('asks again when the cache was emptied or the server says nothing', async () => {
    state.cache = undefined;
    await load();
    assert.equal(state.asked, 1);
    state.scan = null;
    await load();
    await load();
    assert.equal(state.asked, 3);
  });
});

describe('Stations', () => {
  beforeEach(() => Object.assign(state, { offline: false, down: false, disk: {} }));

  it('shows the last list seen when the server is away', async () => {
    await loadStations();
    state.down = true;
    assert.deepEqual(await loadStations(), [{ id: 'r' }]);
    state.offline = true;
    assert.deepEqual(await loadStations(), [{ id: 'r' }]);
  });

  it('fails when it never saw one', async () => {
    state.down = true;
    await assert.rejects(loadStations());
  });
});
