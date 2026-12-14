/** Picking the app's language from the phone's on a first start. */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { matchLanguage } from '@/i18n/systemLanguage';

const codes = ['en', 'es', 'ca', 'zh-CN', 'pt-BR', 'de'] as const;

describe('matchLanguage', () => {
  it('takes an exact match', () => {
    assert.equal(matchLanguage('pt-BR', codes), 'pt-BR');
    assert.equal(matchLanguage('zh-CN', codes), 'zh-CN');
  });
  it('falls back to the base language', () => {
    assert.equal(matchLanguage('es-MX', codes), 'es');
    assert.equal(matchLanguage('es', codes), 'es');
    assert.equal(matchLanguage('pt-PT', codes), 'pt-BR');
    assert.equal(matchLanguage('zh-Hans-CN', codes), 'zh-CN');
    assert.equal(matchLanguage('de_AT', codes), 'de');
  });
  it('leaves Traditional Chinese and unknown languages out', () => {
    assert.equal(matchLanguage('zh-TW', codes), undefined);
    assert.equal(matchLanguage('zh-Hant-HK', codes), undefined);
    assert.equal(matchLanguage('ja-JP', codes), undefined);
    assert.equal(matchLanguage('', codes), undefined);
  });
});
