/** Themes somebody made: reading them and sharing them (src/theme/custom.ts). */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';

import { BASE_THEME, CHOICES, cornersOf, parseTheme, PLAYER_PIECES, PRESETS, themeFile, themeFromFile, THEME_COLOURS, themeGreys, unreadable } from '@/theme/custom';

describe('custom themes', () => {
  it('every preset can be read and survives being saved', () => {
    for (const p of [BASE_THEME, ...PRESETS]) {
      assert.equal(unreadable(p), null, p.name);
      assert.deepEqual(parseTheme(JSON.parse(JSON.stringify(p))), p);
    }
  });
  it('is not fooled by junk', () => {
    for (const bad of [null, 1, 'x', [], {}, { background: 'red' }]) assert.equal(parseTheme(bad), null);
    const t = parseTheme({ background: '#000000', corners: 999, border: -4, cover: 'hexagon', order: ['title', 'nope', 'title'], accent: 'url(x)', name: '  ' })!;
    assert.equal(t.corners, 28);
    assert.equal(t.border, 0);
    assert.equal(t.cover, BASE_THEME.cover);
    assert.equal(t.accent, BASE_THEME.accent);
    assert.equal(t.name, 'Theme');
    assert.equal(t.order[0], 'title');
    assert.deepEqual([...t.order].sort(), [...PLAYER_PIECES].sort());
  });
  it('goes out as a file and comes back the same, as a new one', () => {
    for (const p of [BASE_THEME, ...PRESETS]) {
      const back = themeFromFile(`\uFEFF${themeFile(p)}`)!;
      assert.notEqual(back.id, p.id);
      assert.deepEqual({ ...back, id: p.id }, p);
    }
    assert.equal(themeFromFile('hello'), null);
    assert.equal(themeFromFile('{"accentColor":"#FFFFFF"}'), null);
  });
  it('takes colours set by hand, and only real ones', () => {
    const t = parseTheme({ background: '#000000', colors: { textMuted: '#abcdef', nav: 'blue', nope: '#FFFFFF' } })!;
    assert.deepEqual(t.colors, { textMuted: '#ABCDEF' });
    assert.equal(themeGreys(t).textMuted, '#ABCDEF');
  });
  it('says what cannot be read', () => {
    assert.equal(unreadable({ ...BASE_THEME, text: '#222222' }), 'text');
    assert.equal(unreadable({ ...BASE_THEME, accent: '#151515' }), 'accent');
  });
  it('square means square', () => {
    assert.deepEqual(new Set(Object.values(cornersOf(0))), new Set([0]));
    assert.equal(cornersOf(16).pill, 999);
  });
});

describe('docs/THEMES.md', () => {
  it('names every key and every value there is', () => {
    const doc = readFileSync(new URL('../docs/THEMES.md', import.meta.url), 'utf8');
    const words = [
      ...Object.keys(BASE_THEME).filter((k) => k !== 'id'),
      ...Object.values(CHOICES).flat(),
      ...PLAYER_PIECES,
      ...THEME_COLOURS,
    ];
    assert.deepEqual(words.filter((w) => !doc.includes(`\`${w}\``) && !doc.includes(`"${w}"`)), []);
  });
});
