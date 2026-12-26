import assert from 'node:assert/strict';
import { afterEach, describe, it } from 'node:test';

import { resolveServerUrl } from '@/api/serverAddress';
import { isPrivateHost } from '@/lib/serverUrls';

const realFetch = globalThis.fetch;
afterEach(() => {
  globalThis.fetch = realFetch;
});

/** Answers only at the addresses given, with their status. */
function serve(up: Record<string, number>): string[] {
  const asked: string[] = [];
  globalThis.fetch = (async (url: string) => {
    asked.push(url);
    if (up[url] === undefined) throw new Error('refused');
    return { status: up[url] };
  }) as unknown as typeof fetch;
  return asked;
}

describe('resolveServerUrl', () => {
  it('finds plain http at home when no scheme was typed', async () => {
    serve({ 'http://192.168.1.5:4533/': 200 });
    assert.equal(await resolveServerUrl(' 192.168.1.5:4533/ '), 'http://192.168.1.5:4533');
  });
  it('prefers https when both answer', async () => {
    serve({ 'http://nas:4533/': 200, 'https://nas:4533/': 200 });
    assert.equal(await resolveServerUrl('nas:4533'), 'https://nas:4533');
  });
  it('is not fooled by an https port refusing plain http', async () => {
    serve({ 'http://10.0.0.2/': 400 });
    assert.equal(await resolveServerUrl('10.0.0.2'), 'https://10.0.0.2');
  });
  it('asks nobody when the scheme was typed or the address is public', async () => {
    const asked = serve({ 'http://music.example.com/': 200 });
    assert.equal(await resolveServerUrl('music.example.com'), 'https://music.example.com');
    assert.equal(await resolveServerUrl('http://10.0.0.2'), 'http://10.0.0.2');
    assert.deepEqual(asked, []);
  });
});

describe('isPrivateHost', () => {
  it('tells home addresses from public ones', () => {
    for (const h of ['192.168.1.2:4533', 'nas', 'nas.lan', 'pi.local', '100.101.2.3', 'x.tail1.ts.net']) {
      assert.ok(isPrivateHost(`https://${h}`), h);
    }
    for (const h of ['music.example.com', '8.8.8.8', '100.200.1.1', '172.32.0.1']) {
      assert.ok(!isPrivateHost(`https://${h}`), h);
    }
  });
});
