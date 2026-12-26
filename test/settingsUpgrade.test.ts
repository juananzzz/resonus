/** What a profile saved by an earlier version gets from settings that came later. */
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { beforeEach, describe, it } from 'node:test';

const state = { saved: null as string | null };
Object.assign(globalThis, { __settingsTest: state });
const stub = (code: string) => `data:text/javascript,${encodeURIComponent(code)}`;
const hooks = registerHooks({ resolve(name, context, next) {
  const modules: Record<string, string> = {
    'react-native': 'export const Platform={OS:"android",select:(o)=>o.android??o.default};',
    './auth': 'export const profileScopeId=()=>"p";export const useAuthStore={getState:()=>({}),subscribe:()=>{}};',
    '@/lib/storage': 'export const getItem=async(k)=>k.includes("anguage")?null:globalThis.__settingsTest.saved;export const setItem=async()=>{};',
    '@/lib/query': 'export const queryClient={invalidateQueries:()=>{}};',
    '@/lib/localLibrary': 'export const hashKey=(s)=>s;',
    '@/lib/materialYou': 'export const getSystemAccent=()=>null;',
    '@/lib/artworkEncode': 'export const pushArtworkEncodeFps=()=>{};',
    '@/lib/perfLog': 'export const setPerfEnabled=()=>{};',
    '@/i18n/systemLanguage': 'export const systemLocale=()=>"en";export const matchLanguage=()=>"en";',
    '@/theme': `
      const no = () => {};
      export const applyAccents=no,applyBackdrop=no,applyBackgroundTint=no,applyBorderStyle=no,applyTextScale=no;
      export const applyPureBlack=no,applyThemePreference=no,applyThemeSchedule=no,isThemePreference=()=>false,applyCustomTheme=no;
      export const BACKGROUND_TINTS={},DEFAULT_ACCENT='#35c2a5',PLAIN_ACCENT='#ffffff';
    `,
  };
  return name in modules ? { shortCircuit: true, url: stub(modules[name]) } : next(name, context);
} });
const { useSettings } = await import('@/store/settings');
hooks.deregister();

const colorOf = () => {
  const s = useSettings.getState();
  return [s.albumCoverColor, s.playlistCoverColor];
};

describe('cover color after an update', () => {
  beforeEach(() => {
    state.saved = null;
  });

  it('stays on for a profile saved before it was a setting', async () => {
    state.saved = JSON.stringify({ blurBars: true });
    await useSettings.getState().hydrate();
    assert.deepEqual(colorOf(), [true, true]);
  });

  it('starts off on a new install', async () => {
    await useSettings.getState().hydrate();
    assert.deepEqual(colorOf(), [false, false]);
  });

  it('keeps what was chosen', async () => {
    state.saved = JSON.stringify({ albumCoverColor: false, playlistCoverColor: true });
    await useSettings.getState().hydrate();
    assert.deepEqual(colorOf(), [false, true]);
  });
});
