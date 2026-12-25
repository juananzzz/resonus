/** The deferred removals behind the «Undo» toast. */
import assert from 'node:assert/strict';
import { beforeEach, describe, it } from 'node:test';

import { settleUndo, showUndoToast, useToast } from '@/store/toast';

const tick = () => new Promise((r) => setTimeout(r, 0));

describe('undo toast', () => {
  let log: string[];
  let finish: Record<string, () => void>;
  let fail: Record<string, () => void>;

  function remove(name: string) {
    showUndoToast(name, 'Undo', {
      commit: () => {
        log.push(`write ${name}`);
        return new Promise<void>((done, no) => {
          finish[name] = done;
          fail[name] = () => no(new Error('no network'));
        });
      },
      undo: () => log.push(`undo ${name}`),
      failed: `failed ${name}`,
      refresh: () => log.push(`refresh ${name}`),
    });
  }

  beforeEach(() => {
    log = [];
    finish = {};
    fail = {};
  });

  it('writes when the toast goes, then reads back', async () => {
    remove('a');
    assert.deepEqual(log, []);
    useToast.getState().hide();
    assert.deepEqual(log, ['write a']);
    finish.a();
    await tick();
    assert.deepEqual(log, ['write a', 'refresh a']);
  });

  it('puts back what could not be written, and says so', async () => {
    remove('a');
    useToast.getState().hide();
    fail.a();
    await tick();
    assert.deepEqual(log, ['write a', 'undo a', 'refresh a']);
    assert.equal(useToast.getState().message, 'failed a');
    useToast.getState().hide();
  });

  it('does not read back while another removal waits', async () => {
    remove('a');
    remove('b');
    finish.a();
    await tick();
    assert.deepEqual(log, ['write a']);
    useToast.getState().hide();
    finish.b();
    await tick();
    assert.deepEqual(log, ['write a', 'write b', 'refresh a', 'refresh b']);
  });

  it('reads back the first once the second is undone', async () => {
    remove('a');
    remove('b');
    finish.a();
    await tick();
    useToast.getState().runAction?.();
    useToast.getState().hide();
    assert.deepEqual(log, ['write a', 'undo b', 'refresh a']);
  });

  it('writes one at a time', async () => {
    remove('a');
    remove('b');
    remove('c');
    await tick();
    assert.deepEqual(log, ['write a']);
    finish.a();
    await tick();
    assert.deepEqual(log, ['write a', 'write b']);
    finish.b();
    await tick();
    useToast.getState().hide();
    finish.c();
    await tick();
    assert.deepEqual(log.slice(2), ['write c', 'refresh a', 'refresh b', 'refresh c']);
  });

  it('settles what is waiting, without hanging on a server that does not answer', async () => {
    remove('a');
    const settled = settleUndo(20);
    assert.deepEqual(log, ['write a']);
    await settled;
    assert.equal(useToast.getState().message, null);
    finish.a();
    await tick();
    await settleUndo();
    assert.deepEqual(log, ['write a', 'refresh a']);
  });
});
