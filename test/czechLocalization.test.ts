import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { DICTIONARIES, LANGUAGE_NAMES, LANGUAGES, isLanguage } from '@/i18n/languages';
import {
  albumsLabel, artistsLabel, countWord, downloadsLabel, episodesLabel, minutesLabel,
  playlistsLabel, secondsLabel, songsLabel, translate,
} from '@/i18n/messages';
import { matchLanguage } from '@/i18n/systemLanguage';
import { formatCount, formatPercent } from '@/lib/format';

const language = 'cs';
const codes = LANGUAGES.map(({ code }) => code);

describe('Czech language registration', () => {
  it('is selectable and accepts the saved language code', () => {
    assert.equal(LANGUAGE_NAMES[language], 'Čeština');
    assert.equal(codes.filter((code) => code === language).length, 1);
    assert.equal(isLanguage(language), true);
    assert.equal(isLanguage('cs-CZ'), false);
    assert.equal(translate('Language', language), 'Jazyk');
  });

  it('uses the registered base language for Czech system tags', () => {
    for (const tag of ['cs', 'cs-CZ', 'cs_CZ', 'CS-cz', 'cs-Latn-CZ']) {
      assert.equal(matchLanguage(tag, codes), language, tag);
    }
    assert.equal(matchLanguage('sk-SK', codes), undefined);
    assert.equal(matchLanguage('de-AT', codes), 'de');
    assert.equal(matchLanguage('zh-Hant-HK', codes), undefined);
  });

  it('uses the four context overrides and keeps base-key fallbacks', () => {
    assert.equal(translate('About::artist', language), 'O umělci');
    assert.equal(translate('About::app', language), 'O aplikaci');
    assert.equal(translate('Most played::albums', language), 'Nejčastěji přehrávaná');
    assert.equal(translate('Most played::songs', language), 'Nejčastěji přehrávané');
    assert.equal(translate('Never::expiry', language), 'Bez omezení');
    assert.equal(translate('Never', language), 'Nikdy');
    assert.equal(translate('About::app', 'en'), 'About');
  });

  it('keeps short visual labels and their full Czech counterparts distinct', () => {
    assert.equal(translate('Home::tab', language), 'Domů');
    assert.equal(translate('Home', language), 'Domovská stránka');
    assert.equal(translate('Your library::tab', language), 'Knihovna');
    assert.equal(translate('Your library', language), 'Vaše knihovna');
    assert.equal(translate('Dark::background', language), 'Tmavé');
    assert.equal(translate('Dark', language), 'Tmavý');
    assert.equal(translate('End of song', language), 'Na konci');
    assert.equal(translate('When the song ends', language), 'Na konci skladby');
    assert.equal(translate('Home::tab', 'en'), 'Home');
  });

  it('keeps quick-action labels short and preserves the full action labels', () => {
    assert.equal(translate('Queue::quick action', language), 'Fronta');
    assert.equal(translate('Queue', language), 'Fronta přehrávání');
    assert.equal(translate('Add to queue', language), 'Přidat do fronty');
    assert.equal(translate('Favorite::quick action', language), 'Oblíbené');
    assert.equal(translate('Add to favorites', language), 'Přidat do oblíbených');
    assert.equal(translate('Remove from favorites', language), 'Odebrat z oblíbených');
    assert.equal(translate('Queue::quick action', 'en'), 'Queue');
    assert.equal(translate('Favorite::quick action', 'en'), 'Favorite');
  });

  it('preserves the ten intentionally identical strings', () => {
    for (const text of ['A-Z', 'AirPlay', 'Album', 'Bluetooth', 'Podcast', 'Resonus Wrapped', 'Server']) {
      assert.equal(translate(text, language), text);
    }
    assert.equal(translate('Resonus {version}', language, { version: '0.8.11' }), 'Resonus 0.8.11');
    assert.equal(translate('{n} min', language, { n: 21 }), '21 min');
    assert.equal(DICTIONARIES[language]?.BPM, 'BPM');
    assert.equal(translate('BPM', language), 'BPM');
  });
});

const forms = {
  song: ['skladba', 'skladby', 'skladeb', 'skladby'],
  album: ['album', 'alba', 'alb', 'alba'],
  playlist: ['seznam skladeb', 'seznamy skladeb', 'seznamů skladeb', 'seznamu skladeb'],
  artist: ['umělec', 'umělci', 'umělců', 'umělce'],
  episode: ['epizoda', 'epizody', 'epizod', 'epizody'],
  download: ['stažení', 'stažení', 'stažení', 'stažení'],
  second: ['sekunda', 'sekundy', 'sekund', 'sekundy'],
  minute: ['minuta', 'minuty', 'minut', 'minuty'],
  play: ['přehrání', 'přehrání', 'přehrání', 'přehrání'],
  'full day': ['celý den', 'celé dny', 'celých dnů', 'celého dne'],
};

describe('Czech cardinal counts', () => {
  for (const [kind, [one, few, other, many]] of Object.entries(forms)) {
    it(`inflects ${kind}`, () => {
      assert.equal(countWord(kind, 1, language), one);
      for (const n of [2, 3, 4]) assert.equal(countWord(kind, n, language), few, String(n));
      for (const n of [0, 5, 10, 11, 14, 21, 22, 25, 101, 102, 1000]) {
        assert.equal(countWord(kind, n, language), other, String(n));
      }
      assert.equal(countWord(kind, 1.5, language), many);
      assert.equal(countWord(kind, 2.01, language), many);
    });
  }

  it('uses the magnitude for signed quantities and leaves other languages alone', () => {
    assert.equal(songsLabel(-1, language), '-1 skladba');
    assert.equal(songsLabel(-2, language), '-2 skladby');
    assert.equal(songsLabel(-21, language), '-21 skladeb');
    assert.equal(songsLabel(-1.5, language), '-1,5 skladby');
    assert.equal(songsLabel(21, 'ru'), '21 композиция');
    assert.equal(songsLabel(22, 'pl'), '22 utwory');
    assert.equal(songsLabel(22, 'en'), '22 songs');
    assert.equal(episodesLabel(5, 'de'), '5 episodes');
    assert.equal(translate('About::app', 'es'), 'Acerca de');
  });

  it('formats Czech quantities and preserves an explicitly supplied display count', () => {
    assert.equal(formatCount(1234.5, language), '1\u00a0234,5');
    assert.equal(formatPercent(94, language), '94\u00a0%');
    assert.equal(formatPercent(94, 'en'), '94%');
    assert.equal(songsLabel(1000, language), '1\u00a0000 skladeb');
    assert.equal(songsLabel(1000, 'en'), '1000 songs');
    assert.equal(songsLabel(1.0001, language), '1,0001 skladby');
    assert.equal(albumsLabel(1000, language, '+1\u00a0000'), '+1\u00a0000 alb');
    assert.equal(playlistsLabel(4, language), '4 seznamy skladeb');
    assert.equal(downloadsLabel(21, language), '21 stažení');
  });
});

describe('composed Czech messages', () => {
  it('composes download, export, and playlist selection text', () => {
    const songs = songsLabel(1, language);
    assert.equal(translate('Download “{name}”?', language, { name: 'Má vlast' }), 'Stáhnout „Má vlast“?');
    assert.equal(translate('{songs} will be saved to this device.', language, { songs }), 'Uložení do tohoto zařízení: 1 skladba.');
    assert.equal(translate('{songs} will be saved to this device (about {size}).', language, { songs, size: '32 MB' }), 'Uložení do tohoto zařízení: 1 skladba (přibližně 32 MB).');
    assert.equal(translate('Export {songs}?', language, { songs }), 'Exportovat výběr (1 skladba)?');
    assert.equal(translate('{n} of {songs}', language, { n: 1, songs: songsLabel(22, language) }), '1 / 22 skladeb');
    assert.equal(translate('{n} selected::one', language, { n: 1 }), 'Vybráno: 1');
    assert.equal(translate('{n} of {m} songs exported', language, { n: 2, m: 4 }), 'Exportováno skladeb: 2 z 4');
  });

  it('substitutes the plain count for lyrics selected on the share image', () => {
    assert.equal(translate('{n} of 4 lines on the image', language, { n: 1 }), 'Řádky na obrázku: 1 ze 4');
    assert.equal(translate('{n} of 4 lines on the image', language, { n: 4 }), 'Řádky na obrázku: 4 ze 4');
  });

  it('composes the podcast dialog, timer, and accessibility text', () => {
    assert.equal(translate('{episodes} will be saved to this device ({duration}).', language, { episodes: episodesLabel(2, language), duration: '45 min' }), 'Uložení do tohoto zařízení: 2 epizody (45 min).');
    assert.equal(translate('Will pause after {count}', language, { count: songsLabel(21, language) }), 'Do pozastavení přehrávání zbývá: 21 skladeb');
    assert.equal(translate('Sleep timer ({n} songs left)', language, { n: 22 }), 'Časovač vypnutí (zbývá skladeb: 22)');
    assert.equal(minutesLabel(1, language), '1 minuta');
    assert.equal(minutesLabel(3, language), '3 minuty');
    assert.equal(translate('Forward {count}', language, { count: secondsLabel(10, language) }), 'Posun vpřed: 10 sekund');
    assert.equal(translate('Back {count}', language, { count: secondsLabel(5, language) }), 'Posun zpět: 5 sekund');
    assert.equal(translate('Next story', language), 'Další příběh');
  });

  it('uses Objevitel for both the Wrapped heading and scale', () => {
    assert.equal(translate('The Explorer', language), 'Objevitel');
    assert.equal(translate('Explorer', language), 'Objevitel');
  });

  it('composes Wrapped statistics from a number, a count label, and a standalone noun', () => {
    assert.equal(translate('{songs} and {artists}. Here we go.', language, { songs: songsLabel(1000, language), artists: artistsLabel(22, language) }), '1\u00a0000 skladeb a 22 umělců. Jdeme na\u00a0to.');
    assert.equal(translate('And {count} new songs in your library', language, { count: `+${formatCount(1234, language)}` }), 'Nové skladby v knihovně: +1\u00a0234');
    assert.equal(translate('{songs}, on {albums}', language, { songs: countWord('song', 5, language), albums: albumsLabel(2, language) }), 'skladeb · 2 alba');
    assert.equal(translate("That's {days} of music", language, { days: `1 ${countWord('full day', 1, language)}` }), 'Hudby na 1 celý den');
    assert.equal(translate('{pct}% of your plays', language, { pct: 94 }), '94\u00a0% přehrání se známým formátem');
  });
});
