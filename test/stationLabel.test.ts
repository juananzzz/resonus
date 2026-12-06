import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { stationHost, stationSubtitle } from '@/lib/stationLabel';

describe('stationLabel', () => {
  it('keeps only the host of an address', () => {
    assert.equal(stationHost('https://www.example.org/live?x=1'), 'example.org');
    assert.equal(stationHost('http://user:pw@Stream.Example.com:8000/radio.mp3'), 'stream.example.com');
    assert.equal(stationHost('not a url'), undefined);
    assert.equal(stationHost(undefined), undefined);
  });

  it('prefers the web page over the stream', () => {
    assert.equal(stationSubtitle('https://radio.example', 'http://cdn.example/s'), 'radio.example');
    assert.equal(stationSubtitle(undefined, 'http://cdn.example/s'), 'cdn.example');
    assert.equal(stationSubtitle('', ''), undefined);
  });
});
