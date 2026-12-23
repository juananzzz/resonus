/** Where an album's version shows (#406), undoing what Navidrome appends. */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { albumTitle, splitAlbumVersion } from '@/lib/albumVersion';

describe('splitAlbumVersion', () => {
  it('takes the appended version off the name', () => {
    assert.deepEqual(splitAlbumVersion('Abbey Road (2019 mix)', '2019 mix'), { name: 'Abbey Road', version: '2019 mix' });
  });

  it('takes off a version that brings its own brackets', () => {
    assert.deepEqual(splitAlbumVersion('Album [Deluxe]', '[Deluxe]'), { name: 'Album', version: '[Deluxe]' });
  });

  it('leaves a name the server did not append to', () => {
    assert.deepEqual(splitAlbumVersion('Abbey Road', '2019 mix'), { name: 'Abbey Road', version: '2019 mix' });
  });

  it('leaves the name alone without a version', () => {
    assert.deepEqual(splitAlbumVersion('Live (Remastered)', undefined), { name: 'Live (Remastered)' });
  });

  it('never leaves an empty name', () => {
    assert.equal(splitAlbumVersion(' (x)', 'x').name, ' (x)');
  });
});

describe('albumTitle', () => {
  const appended = { name: 'Abbey Road (2019 mix)', version: '2019 mix' };
  const plain = { name: 'Abbey Road', version: '2019 mix' };

  it('keeps the version after the name inline, appended by the server or not', () => {
    assert.equal(albumTitle(appended, 'inline'), 'Abbey Road (2019 mix)');
    assert.equal(albumTitle(plain, 'inline'), 'Abbey Road (2019 mix)');
  });

  it('drops it from the title below and hidden', () => {
    assert.equal(albumTitle(appended, 'below'), 'Abbey Road');
    assert.equal(albumTitle(appended, 'hide'), 'Abbey Road');
  });
});
