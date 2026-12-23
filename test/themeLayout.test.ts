/** The layout of a theme: tabs, screens, pages and names (src/theme/layout.ts). */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';

import * as L from '@/theme/layout';
import { parseTheme, themeFile, themeFromFile } from '@/theme/custom';

describe('theme layout', () => {
  it('is the app as it comes when there is none, or it is junk', () => {
    for (const raw of [undefined, null, 'x', [], { tabs: 4, home: {}, screens: 'no', artist: [], hide: { a: 1 }, labels: [] }]) {
      assert.deepEqual(L.parseLayout(raw), L.NO_LAYOUT);
    }
  });
  it('always leaves a way to the settings', () => {
    assert.deepEqual(L.parseLayout({ tabs: ['library', 'search'] }).tabs.map((t) => t.to), ['index', 'library', 'search']);
    assert.deepEqual(L.parseLayout({ tabs: ['library', 'options'] }).tabs.map((t) => t.to), ['library', 'options']);
    const many = L.parseLayout({ tabs: L.TAB_NAMES.filter((t) => t !== 'index' && t !== 'options') }).tabs;
    assert.equal(many.length, 7);
    assert.equal(many[0].to, 'index');
  });
  it('keeps to screens that exist, each once', () => {
    const out = L.parseLayout({
      screens: [{ id: 'a' }, { id: 'a' }, { id: 'index' }, { id: '../x' }, ...['b', 'c', 'd', 'e', 'f'].map((id) => ({ id }))],
      tabs: ['a', 'a', 'f', 'queue', 'https://x.y', { to: 'b', label: '  Bee ', icon: 'Bad Icon' }],
    });
    assert.deepEqual(out.screens.map((s) => s.id), ['a', 'b', 'c', 'd', 'e']);
    assert.deepEqual(out.tabs, [{ to: 'index' }, { to: 'a' }, { to: 'b', label: 'Bee' }]);
  });
  it('drops the blocks it cannot draw and bounds the rest', () => {
    const { home } = L.parseLayout({
      home: ['discover', 'nope', { type: 'albums', from: 'genre' }, { type: 'songs', from: 'playlist' }, { type: 'text' },
        { type: 'buttons', items: [{ to: 'nowhere' }] }, { type: 'albums', count: 1e9, columns: 0 }, null, { type: 'script' }],
    });
    assert.deepEqual(home, [
      { type: 'shelf', name: 'discover' },
      { type: 'albums', from: 'newest', shape: 'row', count: 60, columns: 1 },
    ]);
    assert.equal(L.parseLayout({ home: Array(500).fill('discover') }).home.length, 30);
  });
  it('comes back the same from a file', () => {
    const theme = parseTheme({ background: '#000000', layout: { tabs: ['index'], home: ['discover'], artist: { order: ['about'] }, labels: { Home: 'Den' } } })!;
    assert.deepEqual(themeFromFile(themeFile(theme))!.layout, theme.layout);
    assert.equal(theme.layout.artist.order[0], 'about');
    assert.equal(theme.layout.artist.order.length, L.ARTIST_PIECES.length);
  });
  it('names things by their English, by what is read, and never by accident', () => {
    assert.equal(L.labelIn({ Home: 'Den' }, 'Home::tab', 'Inicio'), 'Den');
    assert.equal(L.labelIn({ Inicio: 'Cueva' }, 'Home', 'Inicio'), 'Cueva');
    assert.equal(L.labelIn({}, 'constructor', 'constructor'), undefined);
  });
  it('reads the example in docs whole', () => {
    const file = readFileSync(new URL('../docs/themes/night-radio.json', import.meta.url), 'utf8');
    const raw = JSON.parse(file).layout;
    const { layout } = themeFromFile(file)!;
    assert.deepEqual(layout.tabs, raw.tabs);
    assert.equal(layout.home.length, raw.home.length);
    assert.equal(layout.screens[0].blocks.length, raw.screens[0].blocks.length);
    assert.deepEqual(layout.hide, raw.hide);
  });
  it('is all in docs/THEMES.md', () => {
    const doc = readFileSync(new URL('../docs/THEMES.md', import.meta.url), 'utf8');
    const words = [L.TAB_NAMES, L.PAGE_NAMES, L.SHELVES, L.ALBUMS_FROM, L.SONGS_FROM, L.ARTISTS_FROM, L.SHAPES, L.TEXT_SIZES,
      L.ARTIST_PIECES, L.ALBUM_PARTS, L.HIDEABLE, Object.keys(L.NO_LAYOUT), Object.keys(L.NO_LAYOUT.artist), Object.keys(L.NO_LAYOUT.album)].flat();
    assert.deepEqual(words.filter((w) => !doc.includes(`\`${w}\``) && !doc.includes(`"${w}"`)), []);
  });
});
