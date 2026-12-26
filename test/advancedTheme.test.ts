/** The fine print of a theme, and what the app says when a file is wrong. */
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { describe, it } from 'node:test';

import * as advanced from '@/theme/advanced';
import { brokenLine, unknownIcons } from '@/theme/check';
import { contrastOf, parseTheme, readThemeFile, themeFile, unreadable } from '@/theme/custom';

const read = (theme: object) => readThemeFile(JSON.stringify({ background: '#101010', ...theme }))!;
const said = (theme: object) => read(theme).problems.map((p) => (p.used ? `${p.path} ${p.value} → ${p.used}` : `${p.path} ${p.value}`));

describe('advanced themes', () => {
  it('keeps only what is set and makes sense', () => {
    const { theme } = read({ advanced: { sizes: { space: 900, side: 'wide' }, text: { huge: { size: 40 } }, nope: 1 } });
    assert.deepEqual(theme.advanced, { sizes: { space: 180 }, text: { huge: { size: 40 } } });
    assert.deepEqual(parseTheme({ background: '#101010', advanced: [] })!.advanced, {});
  });
  it('goes out as a file and comes back the same', () => {
    const { theme } = read({ advanced: { player: { controls: ['next', 'play'] }, rows: { lines: [['title', 'year']] } } });
    assert.deepEqual(readThemeFile(themeFile(theme))!.theme.advanced, theme.advanced);
  });
  it('always leaves a way to stop the music', () => {
    assert.deepEqual(read({ advanced: { player: { controls: ['next'] } } }).theme.advanced.player!.controls, ['next', 'play']);
  });
  it('draws another icon in the same weight', () => {
    const has = (n: string) => ['flame', 'flame-outline', 'fish'].includes(n);
    assert.equal(advanced.iconIn({ heart: 'flame' }, 'heart-outline', has), 'flame-outline');
    assert.equal(advanced.iconIn({ heart: 'fish' }, 'heart-outline', has), 'fish');
    assert.equal(advanced.iconIn({ heart: 'nope' }, 'heart', has), 'heart');
    assert.equal(advanced.iconIn({}, 'constructor', has), 'constructor');
  });
});

describe('what the app says of a file', () => {
  it('names the place, what was there and what was used', () => {
    assert.deepEqual(
      said({ corners: 99, cover: 'hexagon', corner: 3, layout: { tabs: ['index', 'radio', 'library'], hide: ['songMenu', 'x'] }, advanced: { text: { big: { size: 3 } } } }),
      ['corners 99 → 28', 'cover "hexagon" → "soft"', 'corner 3', 'layout.tabs[2] "radio"', 'layout.hide[2] "x"', 'advanced.text.big.size 3'],
    );
    assert.deepEqual(said({ layout: { home: ['discover', { type: 'albums', count: 900 }, { type: 'wat' }] } }), ['layout.home[2].count 900 → 60', 'layout.home[3] {"type":"wat"}']);
  });
  it('says nothing of a good one', () => {
    assert.deepEqual(said({ text: '#ffffff', order: ['title', 'cover'], advanced: {}, layout: {} }), []);
  });
  it('finds the line with the typo', () => {
    assert.equal(brokenLine('{\n  "a": 1\n  "b": 2\n}'), 2);
    assert.equal(brokenLine('{\n  "a": [1, 2,]\n}'), 2);
    assert.equal(brokenLine('{ "a": "x'), 1);
    assert.equal(brokenLine('{ "a": [true, null, -1.5e3], "b": {} }'), null);
  });
  it('finds icons that do not exist', () => {
    const raw = { layout: { tabs: [{ to: 'index', icon: 'nope' }] }, advanced: { icons: { heart: 'flame', x: 'heart' } } };
    assert.deepEqual(unknownIcons(raw, (n) => n === 'heart' || n === 'flame').map((p) => p.path), ['layout.tabs[1].icon', 'advanced.icons']);
  });
});

describe('the way out', () => {
  it('is never painted in the colour of what is behind', () => {
    const { theme } = read({ text: '#111111', surface: '#EEEEEE', colors: { nav: '#EEEEEE', navText: '#EEEEEE' } });
    assert.ok(contrastOf(theme.text, theme.background) > 1.6);
    assert.ok(contrastOf(theme.text, theme.surface) > 1.6);
    assert.ok(contrastOf(theme.colors.navText ?? theme.text, '#EEEEEE') > 1.6);
  });
  it('holds for the fine print too', () => {
    const { theme, problems } = read({ text: '#FFFFFF', advanced: { text: { normal: { color: '#111111' } }, parts: { card: { background: '#FFFFFF' }, nav: { background: '#FFFFFF' } } } });
    assert.equal(theme.advanced.text!.normal!.color, undefined);
    assert.equal(theme.advanced.parts!.card!.background, undefined);
    assert.equal(theme.colors.navText, '#000000');
    assert.equal(problems.length, 2);
  });
});

describe('docs/themes', () => {
  const dir = new URL('../docs/themes/', import.meta.url);
  for (const name of readdirSync(dir)) {
    it(`${name} has nothing wrong`, () => {
      const got = readThemeFile(readFileSync(new URL(name, dir), 'utf8'))!;
      assert.deepEqual(got.problems, []);
      assert.equal(unreadable(got.theme), null);
    });
  }
  it('the guide names every key', () => {
    const doc = readFileSync(new URL('../docs/THEMES.md', import.meta.url), 'utf8');
    const words = Object.values(advanced).filter(Array.isArray).flat() as string[];
    assert.deepEqual(words.filter((w) => !doc.includes(`\`${w}\``)), []);
  });
});
